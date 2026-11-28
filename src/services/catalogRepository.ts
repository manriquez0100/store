import { mockBooks } from '../data/mockBooks';
import type { Book } from '../types';
import { matchesBook } from './catalogSearch';

// Firebase is the normal catalog source.  Mocks remain available only while
// configuring a project, or when VITE_CATALOG_SOURCE=mock is explicitly set.
const source = import.meta.env.VITE_CATALOG_SOURCE ?? 'firebase';

/**
 * Firestore document field types returned by the REST API v1.
 * See: https://firebase.google.com/docs/firestore/rest/v1
 */
type FirestoreField = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  arrayValue?: { values?: FirestoreField[] };
};

type FirestoreValue = Record<string, FirestoreField>;

/**
 * Maps a Firestore document to a Book domain object.
 * The Firestore REST API returns fields wrapped in type objects;
 * this function extracts the raw values.
 */
function mapFirestoreBook(doc: { name: string; fields: FirestoreValue }): Book {
  const fields = doc.fields;
  const getString = (key: string) => fields[key]?.stringValue ?? '';
  const getNumber = (key: string) => {
    const field = fields[key];
    if (!field) return 0;

    // Older catalog records were saved as stringValue (e.g. "$ 1,299" and
    // "304 páginas"). Keep them readable while new records use true numbers.
    const raw = field.integerValue ?? field.doubleValue ?? field.stringValue ?? '';
    const normalized = String(raw).replace(/[^\d.]/g, '');
    const value = Number(normalized);
    return Number.isFinite(value) ? value : 0;
  };

  return {
    id: doc.name.split('/').at(-1) || getString('id'),
    title: getString('title') || getString('titulo'),
    author: getString('author') || getString('autor') || 'Autor no disponible',
    publisher: getString('editorial') || getString('publisher') || 'No disponible',
    price: getNumber('price') || getNumber('precio'),
    description: getString('description') || getString('descripcion') || 'Descripción no disponible.',
    category: getString('category') || 'Catálogo',
    format: getString('format') || 'No disponible',
    pages: getNumber('pages') || getNumber('num_paginas'),
    isbn: getString('isbn'),
    searchTerms: fields.searchTerms?.arrayValue?.values?.map(value => value.stringValue ?? '') ?? [getString('textFromQuery')],
    stock: getNumber('stock') || 1,
    delivery: (() => {
      const raw = getString('delivery') || getString('tiempo_entrega') || '15 a 20 días háb.';
      // Transform "Envío rápido" to calculate arrival day from today (+7 days)
      if (raw.includes('rápido') || raw.includes('rápido') || raw.includes('Rápido')) {
        const hoy = new Date();
        const fechaLlegada = new Date(hoy);
        fechaLlegada.setDate(fechaLlegada.getDate() + 7);
        const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
        return `Envío rápido (llega el ${fechaLlegada.getDate()} de ${meses[fechaLlegada.getMonth()]})`;
      }
      return raw;
    })(),
    coverTone: getString('coverTone') || 'midnight',
    imageUrl: getString('imageUrl') || getString('image_url') || getString('portada'),
    imageUrls: [...new Set([
      getString('imageUrl') || getString('image_url') || getString('portada'),
      ...(fields.imageUrls?.arrayValue?.values ?? fields.image_urls?.arrayValue?.values ?? []).map(value => value.stringValue ?? ''),
    ].filter(value => /^https?:\/\//i.test(value)))],
    badge: getString('badge') || undefined,
    source: getString('source'),
    originCountry: getString('originCountry'),
    sellerName: getString('sellerName'),
    sellerLocation: getString('sellerLocation'),
    sellerReputation: getString('sellerReputation'),
    sellerRating: fields.sellerRating?.integerValue !== undefined || fields.sellerRating?.doubleValue !== undefined
      ? getNumber('sellerRating') : undefined,
    shippingNotes: getString('shippingNotes'),
    priceIncludesShipping: fields.priceIncludesShipping?.booleanValue,
  };
}

export type CatalogPage = {
  books: Book[]; total: number; catalogTotal: number;
  page: number; pageSize: number; categories: string[];
};

const apiUrl = (import.meta.env.VITE_CATALOG_API_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');
const pageCache = new Map<string, { at: number; value: CatalogPage }>();
const bookCache = new Map<string, Book>();
const inFlight = new Map<string, Promise<CatalogPage>>();
const CACHE_MS = 5 * 60 * 1000;

function mapBook(document: Record<string, unknown>): Book {
  const field = (value: unknown): FirestoreField => {
    if (Array.isArray(value)) return { arrayValue: { values: value.map(field) } };
    if (typeof value === 'boolean') return { booleanValue: value };
    if (typeof value === 'number') return { doubleValue: value };
    return { stringValue: typeof value === 'string' ? value : '' };
  };
  return mapFirestoreBook({ name: String(document.id), fields: Object.fromEntries(Object.entries(document).map(([key, value]) => [key, field(value)])) });
}

async function request(path: string): Promise<unknown> {
  // The backend returns only the selected page from its shared durable mirror.
  // No browser calls Firestore or polls an aggregation count.
  const response = await fetch(`${apiUrl}/catalog/${path}`, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(typeof body.detail === 'string' ? body.detail : `No se pudo consultar el catálogo (${response.status}).`);
  }
  return response.json();
}

export async function getCatalogPage(page: number, query = '', selection = 0, refresh = false): Promise<CatalogPage> {
  const params = new URLSearchParams({ page: String(page), query: query.trim(), selection: String(selection) });
  const key = params.toString();
  const cached = pageCache.get(key);
  if (!refresh && cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const pending = inFlight.get(key);
  if (pending) return pending;
  const loading = (async () => {
    let result: CatalogPage;
    if (source === 'mock') {
      const filtered = mockBooks.filter(book => matchesBook(book, query));
      const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / 20)));
      result = { books: filtered.slice((current - 1) * 20, current * 20), total: filtered.length,
        catalogTotal: mockBooks.length, page: current, pageSize: 20,
        categories: [...new Set(mockBooks.map(book => book.category))] };
    } else {
      const payload = await request(`books?${params}`) as Omit<CatalogPage, 'books'> & { books: Record<string, unknown>[] };
      result = { ...payload, books: payload.books.map(mapBook) };
    }
    for (const book of result.books) bookCache.set(book.id, book);
    pageCache.delete(key);
    pageCache.set(key, { at: Date.now(), value: result });
    while (pageCache.size > 50) pageCache.delete(pageCache.keys().next().value!);
    return result;
  })();
  inFlight.set(key, loading);
  try { return await loading; } finally { inFlight.delete(key); }
}

export async function getCatalogBook(id: string): Promise<Book> {
  const cached = bookCache.get(id);
  if (cached) return cached;
  const book = source === 'mock' ? mockBooks.find(item => item.id === id)
    : mapBook(await request(`books/${encodeURIComponent(id)}`) as Record<string, unknown>);
  if (!book) throw new Error('No encontramos ese libro.');
  bookCache.set(book.id, book);
  return book;
}
