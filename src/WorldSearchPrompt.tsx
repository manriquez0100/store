import { WorldSearchIcon } from './WorldSearchIcon';
import { useEffect,useRef,useState } from 'react';
export function WorldSearchPrompt({query,busy,error,onConfirm,onClose}:{query:string;busy:boolean;error:string;onConfirm:(phone:string,consent:boolean)=>void;onClose:()=>void}){
  const [register,setRegister]=useState<boolean|null>(null);
  const [phone,setPhone]=useState('');
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;ref.current?.showModal();return()=>{ref.current?.close();previous?.focus();};},[]);
  return <dialog ref={ref} className="world-search-dialog" aria-labelledby="world-search-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}} onClick={e=>{if(e.target===e.currentTarget&&!busy)onClose();}}>
    <p className="eyebrow">Buscamos más allá del catálogo</p><h2 id="world-search-title">Podemos seguir buscando.</h2>
    <p>Buscaremos <strong>«{query}»</strong> en librerías de todo el mundo.</p>
    <p>La búsqueda puede tardar. Si nuestro servicio está ocupado o fuera de línea, tu solicitud quedará guardada y se retomará cuando esté disponible. Las opciones aparecerán conforme las encontremos.</p>
    <h3>¿Quieres registrar tu WhatsApp?</h3><p>Te avisaremos cuando retomemos la búsqueda y cuando los resultados estén listos. La librería enviará personalmente estos avisos.</p>
    <div role="group" aria-label="Registrar WhatsApp"><button type="button" disabled={busy} aria-pressed={register===true} onClick={()=>setRegister(true)}>Sí, recibir avisos</button><button type="button" disabled={busy} aria-pressed={register===false} onClick={()=>{setRegister(false);setPhone('');}}>No, continuar sin WhatsApp</button></div>
    {register&&<label className="world-phone">Tu WhatsApp<input type="tel" inputMode="tel" autoComplete="tel" maxLength={24} placeholder="10 dígitos o código de país" value={phone} onChange={e=>setPhone(e.target.value)} disabled={busy}/><small>Al continuar autorizas el contacto únicamente sobre esta búsqueda. Tu número no será público.</small></label>}
    {error&&<p role="alert" className="status error">{error}</p>}<div><button type="button" className="world-confirm" disabled={busy||register===null||(register&&!phone.trim())} onClick={()=>onConfirm(register?phone:'',register===true)}><WorldSearchIcon/>{busy?'Iniciando búsqueda…':'Sí, buscar en el mundo'}</button><button type="button" disabled={busy} onClick={onClose}>Ahora no</button></div>
  </dialog>;
}
