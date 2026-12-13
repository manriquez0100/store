import { useEffect, useRef, useState } from 'react';
import type { Book } from './types';
import { createBookCardImage } from './services/bookCardImage';
import { canChooseCardFolder, cardFilename, prepareCardDestination, recordCardFailure, saveBookCard } from './services/cardDownload';

export function BookShareCard({ book }: { book: Book }) {
  const [busy, setBusy] = useState('');
  const [status, setStatus] = useState('');
  const [prepared,setPrepared]=useState<Blob|null>(null);
  const [downloadUrl,setDownloadUrl]=useState('');
  useEffect(()=>{if(!prepared)return;const url=URL.createObjectURL(prepared);setDownloadUrl(url);return()=>URL.revokeObjectURL(url);},[prepared]);
  const image = useRef<{ key: string; promise: ReturnType<typeof createBookCardImage> } | null>(null);
  function getImage() {
    // Rebuild relative countdowns each minute, and immediately at expiry.
    const deadline=Date.parse(book.supplierOfferExpiresAt??'');
    const key = JSON.stringify([book,Math.floor(Date.now()/60000),Date.now()<deadline]);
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
    let phase='permission';
    try {
      if (action === 'copy') {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
          setStatus('Este navegador no permite copiar imágenes. Usa «Descargar tarjeta».'); return;
        }
        const pending = getImage();
        phase='clipboard';
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pending.then(result => result.blob) })]);
        const result = await pending;
        setStatus(`Tarjeta copiada. Pégala en Messenger con Ctrl+V.${result.missingCover ? ' Se usó una portada neutra porque no se pudo cargar la imagen.' : ''}`);
      } else {
        const destination = await prepareCardDestination();
        phase='generation';
        const result = await getImage();
        setPrepared(result.blob);phase='download';
        const saved = await saveBookCard(result.blob, book.title, destination);
        setStatus(`${saved}${result.missingCover ? ' Se usó una portada neutra porque no se pudo cargar la imagen.' : ''}`);
      }
    } catch (error) { image.current = null;recordCardFailure(phase,error); setStatus((error as Error).message?.startsWith('No pudimos cargar la portada') ? (error as Error).message : (error as Error).name === 'AbortError' ? 'Guardado cancelado.' : phase==='generation'?'No se pudo generar el PNG de la tarjeta. Reintenta; aún no se ha enviado ninguna descarga.':action === 'copy' ? 'No se pudo copiar la tarjeta. Permite el portapapeles o usa «Descargar tarjeta».' : 'El PNG no pudo guardarse en el destino. Usa el enlace de descarga directa si aparece abajo.'); }
    finally { setBusy(''); }
  }
  async function changeFolder() {
    setBusy('folder');
    try { await prepareCardDestination(true); setStatus('Carpeta de tarjetas seleccionada. Ya puedes descargar la tarjeta.'); }
    catch (error) { setStatus((error as Error).name === 'AbortError' ? 'Selección de carpeta cancelada.' : 'No se pudo seleccionar la carpeta.'); }
    finally { setBusy(''); }
  }
  return <section className="book-share-card" data-analytics-area="book" aria-label="Compartir libro como imagen"><p>Comparte este hallazgo</p><div><button disabled={!!busy} data-analytics="book_card_copy" onClick={() => share('copy')}>{busy === 'copy' ? 'Copiando…' : 'Copiar tarjeta'}</button><button disabled={!!busy} data-analytics="book_card_download" onClick={() => share('download')}>{busy === 'download' ? 'Preparando…' : 'Descargar tarjeta'}</button>{canChooseCardFolder()&&<button disabled={!!busy} onClick={changeFolder}>Elegir carpeta</button>}</div>{canChooseCardFolder()&&<small>Al descargar por primera vez, elige Descargas. Crearemos store/tarjetas y recordaremos la carpeta.</small>}<small role="status">{status}</small>{downloadUrl&&<a href={downloadUrl} download={cardFilename(book.title)}>¿No comenzó la descarga? Guardar el PNG ya preparado</a>}</section>;
}
