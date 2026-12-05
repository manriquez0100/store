type CardFile = { createWritable(): Promise<{ write(blob: Blob): Promise<void>; close(): Promise<void> }> };
type CardDirectory = {
  name: string;
  queryPermission(options: {mode: 'readwrite'}): Promise<PermissionState>;
  requestPermission(options: {mode: 'readwrite'}): Promise<PermissionState>;
  getDirectoryHandle(name: string, options: {create: true}): Promise<CardDirectory>;
  getFileHandle(name: string, options: {create: true}): Promise<CardFile>;
};
type DirectoryWindow = Window & { showDirectoryPicker?: (options: {id: string; mode: 'readwrite'; startIn: 'downloads'}) => Promise<CardDirectory> };
export type CardDestination = {kind: 'backend'} | {kind: 'folder'; directory: CardDirectory} | {kind: 'browser'};
let remembered: CardDirectory | null = null;

function localPage() { return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname); }
export function canChooseCardFolder() { return !localPage() && !!(window as DirectoryWindow).showDirectoryPicker; }

async function folderStorage(value?: CardDirectory): Promise<CardDirectory | null> {
  if (typeof indexedDB === 'undefined') return remembered;
  try {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('lbm-card-downloads', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('preferences');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction('preferences', value ? 'readwrite' : 'readonly');
        const request = value ? transaction.objectStore('preferences').put(value, 'cards-directory') : transaction.objectStore('preferences').get('cards-directory');
        let result: CardDirectory | null = value || null;
        request.onsuccess = () => { if (!value) result = request.result || null; };
        transaction.oncomplete = () => resolve(result);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
    } finally { database.close(); }
  } catch { return remembered; }
}

// Obtain permission during the download click, before generating/loading the image.
export async function prepareCardDestination(changeFolder = false): Promise<CardDestination> {
  if (localPage()) return {kind: 'backend'};
  const picker = (window as DirectoryWindow).showDirectoryPicker;
  if (!picker) return {kind: 'browser'};
  let directory = changeFolder ? null : remembered || await folderStorage();
  if (directory) {
    const options = {mode: 'readwrite'} as const;
    const allowed = await directory.queryPermission(options) === 'granted'
      || await directory.requestPermission(options) === 'granted';
    if (!allowed) directory = null;
  }
  if (!directory) {
    directory = await picker.call(window, {id: 'lbm-book-cards', mode: 'readwrite', startIn: 'downloads'});
    // Selecting Descargas creates store/tarjetas; selecting either subfolder works too.
    if (directory.name.toLowerCase() !== 'tarjetas') {
      if (directory.name.toLowerCase() !== 'store') directory = await directory.getDirectoryHandle('store', {create: true});
      directory = await directory.getDirectoryHandle('tarjetas', {create: true});
    }
    remembered = directory;
    await folderStorage(directory);
  }
  return {kind: 'folder', directory};
}

export function cardFilename(title: string) {
  const slug = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'libro';
  return `tarjeta-${slug}-${Date.now()}-${crypto.randomUUID().slice(0,8)}.png`;
}

function browserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveBookCard(blob: Blob, title: string, destination: CardDestination): Promise<string> {
  const filename = cardFilename(title);
  if (destination.kind === 'folder') {
    const file = await destination.directory.getFileHandle(filename, {create: true});
    const output = await file.createWritable();
    await output.write(blob); await output.close();
    return `Tarjeta guardada en tu carpeta «tarjetas»: ${filename}`;
  }
  if (destination.kind === 'backend') {
    try {
      const host = location.hostname === 'localhost' ? 'localhost' : '127.0.0.1';
      const response = await fetch(`http://${host}:8000/catalog/cards?title=${encodeURIComponent(title)}`, {
        method: 'POST', headers: {'Content-Type': 'image/png'}, body: blob, signal: AbortSignal.timeout(5000),
      });
      const data = await response.json();
      if (!response.ok || !data.saved || !data.path) throw new Error('No se pudo guardar en la carpeta local.');
      return `Tarjeta guardada en ${data.path}`;
    } catch {
      browserDownload(blob, filename);
      return 'Tarjeta descargada con la ubicación habitual del navegador. Inicia el backend local para guardarla automáticamente en Descargas/store/tarjetas.';
    }
  }
  browserDownload(blob, filename);
  return 'Tarjeta descargada en PNG. Este navegador utiliza su carpeta habitual de descargas.';
}
