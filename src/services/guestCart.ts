import { applyPromotion } from './promotionPrice';
import { withDeliveryBase } from './delivery';
import type { Book } from '../types';

export const CART_KEY = `guest-cart-v1:${import.meta.env.VITE_FIREBASE_PROJECT_ID ?? 'local'}`;

// Store only public catalog data. Prices in this snapshot are rechecked at checkout.
export function cartBook(value: unknown): Book | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== 'string' || !raw.id || raw.id.includes('/') || typeof raw.title !== 'string' || !raw.title.trim()) return null;
  const text = (key: string, fallback = '') => typeof raw[key] === 'string' ? (raw[key] as string) : fallback;
  const number = (key: string, fallback = 0) => typeof raw[key] === 'number' && Number.isFinite(raw[key]) ? Math.max(0, raw[key] as number) : fallback;
  return applyPromotion({
    quantity: Number.isSafeInteger(raw.quantity) ? Math.max(1, Math.min(20, raw.quantity as number)) : 1,
    supplierListPrice:number('supplierListPrice'),supplierOfferPrice:number('supplierOfferPrice'),supplierOfferStartedAt:text('supplierOfferStartedAt'),supplierOfferExpiresAt:text('supplierOfferExpiresAt'),
    retailRegularPrice:number('retailRegularPrice'),retailOfferPrice:number('retailOfferPrice'),retailOfferStartedAt:text('retailOfferStartedAt'),retailOfferExpiresAt:text('retailOfferExpiresAt'),
    retailOfferDisabled:raw.retailOfferDisabled===true,
    promotionCostFloor:typeof raw.promotionCostFloor==='number'?raw.promotionCostFloor:undefined,regularPrice:typeof raw.regularPrice==='number'?raw.regularPrice:undefined,promotionId:text('promotionId'),promotionPrice:typeof raw.promotionPrice==='number'?raw.promotionPrice:undefined,promotionRegularPrice:typeof raw.promotionRegularPrice==='number'?raw.promotionRegularPrice:undefined,promotionExpiresAt:text('promotionExpiresAt'),
    id: raw.id, title: raw.title, author: text('author', 'Autor no disponible'),
    publisher: text('publisher'), price: number('price'), description: text('description'),
    edition:text('edition'),year:text('year'),condition:text('condition'),category: text('category'), format: text('format'), pages: number('pages'), isbn: text('isbn'),
    stock: number('stock', 1), delivery: text('delivery'), deliveryBaseDate: /^\d{4}-\d{2}-\d{2}$/.test(text('deliveryBaseDate'))?text('deliveryBaseDate'):undefined, coverTone: text('coverTone', 'midnight'),
    imageUrls:Array.isArray(raw.imageUrls)?raw.imageUrls.filter((v):v is string=>typeof v==='string'&&/^(https?:\/\/|\/(?!\/))/i.test(v)).slice(0,20):[],
    imageUrl: /^(https?:\/\/|\/(?!\/))/i.test(text('imageUrl')) ? text('imageUrl') : '', source: text('source'),
    priceIncludesShipping: typeof raw.priceIncludesShipping === 'boolean' ? raw.priceIncludesShipping : undefined,
  });
}

export function parseCart(raw: string | null): Book[] {
  try {
    const values: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(values)) return [];
    const books = values.map(cartBook).filter((book): book is Book => !!book);
    return [...new Map(books.map(book => [book.id, book])).values()];
  } catch { return []; }
}

export function addCartBook(books: Book[], book: Book): Book[] {
  const snapshot = cartBook(withDeliveryBase(book));
  if (!snapshot) return books;
  return books.some(item => item.id === book.id)
    ? books.map(item => item.id === book.id ? { ...snapshot, quantity: Math.min(20, (item.quantity || 1) + 1) } : item)
    : [...books, snapshot];
}
