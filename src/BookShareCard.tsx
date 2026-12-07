import { useRef, useState } from 'react';
import type { Book } from './types';
import { createBookCardImage } from './services/bookCardImage';
import { canChooseCardFolder, prepareCardDestination, saveBookCard } from './services/cardDownload';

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
        const destination = await prepareCardDestination();
        const result = await getImage();
        const saved = await saveBookCard(result.blob, book.title, destination);
        setStatus(`${saved}${result.missingCover ? ' Se usó una portada neutra porque no se pudo cargar la imagen.' : ''}`);
      }
    } catch (error) { image.current = null; setStatus((error as Error).message?.startsWith('No pudimos cargar la portada') ? (error as Error).message : (error as Error).name === 'AbortError' ? 'Guardado cancelado.' : action === 'copy' ? 'No se pudo copiar la tarjeta. Permite el portapapeles o usa «Descargar tarjeta».' : 'No se pudo guardar la tarjeta. Comprueba el acceso a la carpeta e intenta de nuevo.'); }
    finally { setBusy(''); }
  }
  async function changeFolder() {
    setBusy('folder');
    try { await prepareCardDestination(true); setStatus('Carpeta de tarjetas seleccionada. Ya puedes descargar la tarjeta.'); }
    catch (error) { setStatus((error as Error).name === 'AbortError' ? 'Selección de carpeta cancelada.' : 'No se pudo seleccionar la carpeta.'); }
    finally { setBusy(''); }
  }
  return <section className="book-share-card" aria-label="Compartir libro como imagen"><p>Comparte este hallazgo</p><div><button disabled={!!busy} onClick={() => share('copy')}>{busy === 'copy' ? 'Copiando…' : 'Copiar tarjeta'}</button><button disabled={!!busy} onClick={() => share('download')}>{busy === 'download' ? 'Preparando…' : 'Descargar tarjeta'}</button>{canChooseCardFolder()&&<button disabled={!!busy} onClick={changeFolder}>Elegir carpeta</button>}</div>{canChooseCardFolder()&&<small>Al descargar por primera vez, elige Descargas. Crearemos store/tarjetas y recordaremos la carpeta.</small>}<small role="status">{status}</small></section>;
}
