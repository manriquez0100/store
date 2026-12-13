import { useEffect, useRef, useState } from 'react';
import { hideAffiliatePopup, myAffiliate, registerAffiliate, recoverAffiliate, updateAffiliatePhoto } from './services/affiliates';
import type { Affiliate, AffiliateSearchKind } from './services/affiliates';
import { createAffiliateCardImage } from './services/affiliateCardImage';
import { browserDownload } from './services/cardDownload';
import { prepareAffiliatePhoto } from './services/affiliatePhoto';
import './affiliates.css';

function AffiliatePhotoPicker({photo,disabled,onPick,onRemove,description}:{photo?:string;disabled:boolean;onPick:(file:File)=>void;onRemove:()=>void;description:string}) {
  return <div className="affiliate-photo-picker">{photo&&<img src={photo} alt="Vista previa de tu foto de afiliado"/>}<label>Foto para tu tarjeta (opcional)<input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled} onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)onPick(file);}}/><small>JPG, PNG o WebP de hasta 10 MB. La recortamos al centro y comprimimos para tu tarjeta.</small></label><small>{description}</small>{photo&&<button type="button" disabled={disabled} onClick={onRemove}>Quitar foto</button>}</div>;
}

export function AffiliateProgram({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [stage, setStage] = useState<'invite' | 'register' | 'recover' | 'ready'>('invite');
  const [data, setData] = useState({ name: '', phone: '', email: '', code: '', consent: false, photoDataUrl: '' });
  const [affiliate, setAffiliate] = useState<Affiliate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [searchKind,setSearchKind] = useState<AffiliateSearchKind>('email');
  const [searchValue,setSearchValue] = useState('');
  const [image,setImage] = useState<Blob|null>(null);
  const [imageUrl,setImageUrl] = useState('');
  const [imageStatus,setImageStatus] = useState('');
  const [canEditPhoto,setCanEditPhoto] = useState(false);
  const [photoStatus,setPhotoStatus] = useState('');
  useEffect(()=>{if(!image){setImageUrl('');return;}const url=URL.createObjectURL(image);setImageUrl(url);return()=>URL.revokeObjectURL(url);},[image]);
  useEffect(() => { dialog.current?.showModal(); }, []);
  function close() {
    onClose();
  }
  function ready(value: Affiliate, own=false) {
    setAffiliate(value);setCanEditPhoto(own);setPhotoStatus(''); setStage('ready');setCopied(false);setImage(null);setImageStatus('');
  }
  async function begin(next:'register'|'recover') {
    setStage(next);setBusy(true); setError('');
    try { const own = await myAffiliate(); if (own.affiliate) ready(own.affiliate,true); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  async function recover(event:React.FormEvent) {
    event.preventDefault();setBusy(true);setError('');
    try { ready(await recoverAffiliate(searchKind,searchValue)); }
    catch(cause){setError((cause as Error).message);}
    finally{setBusy(false);}
  }
  async function selectPhoto(file:File,forProfile=false){
    setBusy(true);setError('');setPhotoStatus('Preparando foto…');
    try{
      const photo=await prepareAffiliatePhoto(file);
      if(forProfile)await changePhoto(photo);
      else{setData(current=>({...current,photoDataUrl:photo}));setPhotoStatus('Foto lista. Se guardará al completar tu registro.');}
    }catch(cause){setError((cause as Error).message);setPhotoStatus('');}
    finally{setBusy(false);}
  }
  async function changePhoto(photoDataUrl:string){
    if(!affiliate)return;
    const changed=canEditPhoto?await updateAffiliatePhoto(photoDataUrl):{...affiliate,photoDataUrl};
    setAffiliate(changed);setImage(null);setImageStatus('');
    setPhotoStatus(canEditPhoto?'Foto actualizada en tu perfil. Vuelve a descargar la tarjeta.':'Foto lista para esta tarjeta. Vuelve a descargarla.');
  }
  async function removeProfilePhoto(){
    setBusy(true);setError('');
    try{await changePhoto('');}catch(cause){setError((cause as Error).message);}
    finally{setBusy(false);}
  }
  async function downloadImage(){
    if(!affiliate||busy)return;
    setBusy(true);setError('');setImageStatus('Preparando tu imagen…');
    try{
      const blob=image||await createAffiliateCardImage(affiliate);setImage(blob);
      browserDownload(blob,`codigo-${affiliate.code}-buena-memoria.png`);
      setImageStatus('PNG preparado. Revisa las descargas de tu navegador; también puedes usar el enlace de abajo.');
    }catch(cause){setError((cause as Error).message);setImageStatus('');}
    finally{setBusy(false);}
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try { ready(await registerAffiliate(data),true); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="affiliate-dialog" aria-labelledby="affiliate-title" onCancel={close}>
    <button className="affiliate-close" type="button" aria-label="Cerrar programa de afiliados" onClick={close}>×</button>
    <p className="eyebrow">Los libros de la buena memoria · Comunidad</p>
    <h2 id="affiliate-title">{stage === 'ready' ? 'Tu código, listo para compartir.' : stage === 'recover' ? 'Consulta tu código promocional.' : '¿Quieres ganar dinero recomendando libros?'}</h2>
    <div className="affiliate-mode" aria-label="Registro o consulta de código"><button type="button" disabled={busy} aria-pressed={stage==='register'} onClick={()=>void begin('register')}>Quiero afiliarme</button><button type="button" disabled={busy} aria-pressed={stage==='recover'||stage==='ready'} onClick={()=>void begin('recover')}>Ya tengo un código</button></div>
    {stage === 'invite' && <>
      <p>Gana <strong>$20 MXN por cada compra terminada</strong> con tu código. La comisión se genera cuando el libro se entrega al cliente y su pago con Mercado Pago está aprobado.</p>
      <ol className="affiliate-steps"><li><b>01</b><span><strong>Afíliate</strong>Registra tus datos.</span></li><li><b>02</b><span><strong>Obtén tu código promocional</strong>Hasta 5 letras o números, fácil de recordar.</span></li><li><b>03</b><span><strong>Comparte con tus amigos y gana $20 por compra</strong>Cuando el pedido con tu código se entregue y su pago esté aprobado.</span></li></ol>
      <p className="affiliate-terms">Son $20 MXN por pedido entregado, aunque incluya varios libros. No cuentan pedidos cancelados, reembolsados, compras propias o pagos pendientes. La librería liquida las comisiones de forma manual.</p>
      <div className="affiliate-actions"><button type="button" onClick={close}>Seguir explorando libros</button></div>
    </>}
    {stage === 'recover' && <form onSubmit={recover}>
      <p>¿Ya te registraste? Consulta y descarga tu código sin volver a afiliarte, incluso desde otro navegador.</p>
      <div className="affiliate-search-kinds" role="group" aria-label="Consultar por">{([['email','Correo'],['phone','Teléfono'],['name','Nombre completo'],['code','Código']] as const).map(([kind,label])=><button key={kind} type="button" disabled={busy} aria-pressed={searchKind===kind} onClick={()=>{setSearchKind(kind);setSearchValue('');setError('');}}>{label}</button>)}</div>
      <label>{searchKind==='email'?'Correo registrado':searchKind==='phone'?'Teléfono registrado':searchKind==='name'?'Nombre completo registrado':'Tu código promocional'}<input key={searchKind} type={searchKind==='email'?'email':searchKind==='phone'?'tel':'text'} autoComplete={searchKind==='email'?'email':searchKind==='phone'?'tel':searchKind==='name'?'name':'off'} required maxLength={searchKind==='code'?5:searchKind==='name'?120:200} value={searchValue} disabled={busy} onChange={e=>setSearchValue(searchKind==='code'?e.target.value.toUpperCase():e.target.value)} /></label>
      {searchKind==='name'&&<small>Escribe el nombre completo tal como lo registraste. Si hay coincidencias o no aparece, usa tu correo o teléfono.</small>}
      <button type="submit" className="affiliate-primary" disabled={busy}>{busy?'Consultando…':'Consultar mi código'}</button>
      <small>La consulta muestra únicamente el nombre público y el código; no modifica tu registro.</small>
    </form>}
    {stage === 'register' && <form onSubmit={submit}>
      <label>Nombre del creador<input autoComplete="name" required minLength={3} maxLength={120} value={data.name} onChange={e => setData(d => ({ ...d, name: e.target.value }))} /></label>
      <label>Teléfono / WhatsApp<input type="tel" autoComplete="tel" required minLength={10} maxLength={20} value={data.phone} onChange={e => setData(d => ({ ...d, phone: e.target.value }))} /></label>
      <label>Correo electrónico<input type="email" autoComplete="email" required maxLength={200} value={data.email} onChange={e => setData(d => ({ ...d, email: e.target.value }))} /></label>
      <label>Elige tu código promocional<input className="affiliate-code-input" required minLength={1} maxLength={5} pattern="[A-Z0-9]{1,5}" autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="LIBRO" value={data.code} onChange={e => setData(d => ({ ...d, code: e.target.value.toUpperCase() }))} /><small>De 1 a 5 letras mayúsculas o números. Cada código es único.</small></label>
      <AffiliatePhotoPicker photo={data.photoDataUrl} disabled={busy} onPick={file=>void selectPhoto(file)} onRemove={()=>{setData(current=>({...current,photoDataUrl:''}));setPhotoStatus('Foto eliminada del formulario.');}} description="La foto se guardará en tu perfil y aparecerá en la imagen promocional que compartas."/><small role="status">{photoStatus}</small>
      <p className="affiliate-terms">Recibes $20 MXN por cada pedido con tu código que se entregue al cliente y tenga su pago de Mercado Pago aprobado, aunque incluya varios libros. No cuentan compras propias, canceladas, reembolsadas o con contracargo. El código no aplica un descuento al comprador. La librería liquida las comisiones manualmente y confirma contigo su fecha de pago. Los clientes pagan directamente a la librería; el afiliado no cobra en su nombre.</p>
      <label className="affiliate-consent"><input type="checkbox" required checked={data.consent} onChange={e => setData(d => ({ ...d, consent: e.target.checked }))} /><span>Acepto estas condiciones y autorizo guardar mis datos para gestionar el programa y contactarme por teléfono o correo. Mi nombre se mostrará al comprador que use mi código; mi foto opcional se usará en mi tarjeta promocional. Mi teléfono y correo serán privados.</span></label>
      <button type="submit" className="affiliate-primary" disabled={busy}>{busy ? 'Registrando…' : 'Crear mi código'}</button><button type="button" disabled={busy} onClick={()=>void begin('recover')}>Ya me registré: consultar mi código</button>
    </form>}
    {stage === 'ready' && affiliate && <div className="affiliate-success">
      <p>{affiliate.name}, comparte este código con tus amigos o tu comunidad:</p><strong className="affiliate-code">{affiliate.code}</strong>
      <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(affiliate.code); setCopied(true); } catch { setError('Selecciona el código y cópialo manualmente.'); } }}>{copied ? 'Código copiado ✓' : 'Copiar código'}</button>
      <p>Pídeles que lo ingresen al preparar su pago con Mercado Pago. Verán tu nombre. Ganarás <strong>$20 MXN por cada pedido entregado</strong> con pago aprobado.</p>
      <AffiliatePhotoPicker photo={affiliate.photoDataUrl} disabled={busy} onPick={file=>void selectPhoto(file,true)} onRemove={()=>void removeProfilePhoto()} description={canEditPhoto?'La foto se guardará en tu perfil y aparecerá en tus tarjetas promocionales.':'Puedes personalizar la foto de esta tarjeta. Para guardarla en tu perfil, usa el navegador donde te afiliaste.'}/><small role="status">{photoStatus}</small>
      <div className="affiliate-image-tools"><button type="button" className="affiliate-primary" disabled={busy} onClick={()=>void downloadImage()}>{busy?'Preparando imagen…':'Descargar imagen de mi código'}</button><small>Descarga y comparte esta imagen con tus amigos. Recibirás comisiones por cada pedido entregado con pago aprobado.</small><p role="status">{imageStatus}</p>{imageUrl&&<><img className="affiliate-image-preview" src={imageUrl} alt={`Imagen para compartir el código ${affiliate.code} de ${affiliate.name}`}/><a href={imageUrl} download={`codigo-${affiliate.code}-buena-memoria.png`}>Guardar el PNG ya preparado</a></>}</div>
      <p className="affiliate-terms">Puedes consultar tu código desde «Ya tengo un código» usando tus datos registrados. Para actualizar tus datos o consultar la liquidación de tus comisiones, contacta a la librería.</p>
      <button type="button" className="affiliate-primary" onClick={close}>Listo, seguir explorando</button>
    </div>}
    {error && <p role="alert" className="affiliate-error">{error}</p>}
    <div className="affiliate-dismiss">
      <button type="button" onClick={()=>{
        if(hideAffiliatePopup())onClose();
        else setError('El navegador no pudo guardar esta preferencia. Puedes cerrar la ventana con la ×.');
      }}>Dejar de mostrar este popup</button>
      <small>Siempre podrás abrirlo desde la sección de afiliados de la tienda.</small>
    </div>
  </dialog>;
}

export function AffiliateInvitation({ onOpen }: { onOpen: () => void }) {
  return <section className="affiliate-invitation" id="programa-afiliados" aria-labelledby="affiliate-invitation-title">
    <div><p className="eyebrow">Una recomendación puede llevar muy lejos</p>
      <h2 id="affiliate-invitation-title">Comparte tu gusto por los libros.<br/><em>Gana $20 por compra terminada.</em></h2>
      <p>Afíliate, obtén tu código y compártelo con tus amigos. Recibes $20 MXN por cada pedido con tu código que se entregue al cliente y tenga su pago de Mercado Pago aprobado.</p>
    </div><button type="button" data-analytics="affiliate_open" onClick={onOpen}>¿Quieres ganar dinero recomendando libros? <span aria-hidden="true">↗</span></button>
  </section>;
}
