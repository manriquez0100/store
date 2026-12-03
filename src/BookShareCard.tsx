import { useRef, useState } from 'react';
import type { Book } from './types';
import { createBookCardImage } from './services/bookCardImage';

export function BookShareCard({ book }: { book: Book }) {
  const [busy, setBusy] = useState('');
  const [status, setStatus] = useState('');
  const image = useRef<{ key: string; promise: ReturnType<typeof createBookCardImage> } | null>(null);
  function getImage() {
    const key = JSON.stringify(book);
    if (image.current?.key !== key) {
      const promise = createBookCardImage(book);
      image.current = { key, promise };
      promise.catch(() => { if (image.current?.promise === promise) image.current = null; });
    }
    return image.current!.promise;
  }
  async function share(action: 'copy' | 'download') {
    if (busy) return;
    setBusy(action); setStatus('Preparando tarjeta…');
    try {
      if (action === 'copy') {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
          setStatus('Este navegador no permite copiar imágenes. Usa «Descargar tarjeta».'); return;
        }
        const pending = getImage();
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pending.then(result => result.blob) })]);
        const result = await pending;
        setStatus(`Tarjeta copiada. Pégala en Messenger con Ctrl+V.${result.missingCover ? ' Se usó una portada neutra porque no se pudo cargar la imagen.' : ''}`);
      } else {
        const result = await getImage();
        const url = URL.createObjectURL(result.blob);
        const link = document.createElement('a'); link.href = url; link.download = `tarjeta-libro-${Date.now()}.png`; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus(`Tarjeta descargada en PNG.${result.missingCover ? ' Se usó una portada neutra porque no se pudo cargar la imagen.' : ''}`);
      }
    } catch { setStatus(action === 'copy' ? 'No se pudo copiar la tarjeta. Permite el portapapeles o usa «Descargar tarjeta».' : 'No se pudo generar la tarjeta. Intenta de nuevo.'); }
    finally { setBusy(''); }
  }
  return <section className="book-share-card" aria-label="Compartir libro como imagen"><p>Comparte este hallazgo</p><div><button disabled={!!busy} onClick={() => share('copy')}>{busy === 'copy' ? 'Copiando…' : 'Copiar tarjeta'}</button><button disabled={!!busy} onClick={() => share('download')}>{busy === 'download' ? 'Preparando…' : 'Descargar tarjeta'}</button></div><small role="status">{status}</small></section>;
}
