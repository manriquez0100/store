import { Policies } from './Trust';
import { contactLink, WHATSAPP_NUMBER } from './services/paymentInstructions';
import { WhatsAppIcon } from './WhatsAppIcon';
import {useState} from 'react';
import {analyticsScope,developerAnalyticsState,setDeveloperAnalyticsRecording} from './services/developerAnalytics';

export function SiteFooter({ onAffiliates }: { onAffiliates: () => void }) {
  const [developerState,setDeveloperState]=useState(developerAnalyticsState);
  const recording=developerState==='recording';
  return <footer className="site-footer">
    <div className="footer-content">
      <div className="footer-about">
        <a className="footer-brand" href="/">Los libros de la buena memoria</a>
        <p>Buscamos el libro que no has encontrado y lo llevamos hasta tu hogar.</p>
        <p className="footer-since">León, Guanajuato · Desde 2021</p>
      </div>
      <section aria-labelledby="footer-contact-title">
        <h2 id="footer-contact-title">Hablemos de tu próximo libro</h2>
        <address className="footer-contact">
          <a href={contactLink('Hola, me gustaría recibir información sobre un libro.')} target="_blank" rel="noreferrer"><WhatsAppIcon /> Escríbenos por WhatsApp ↗</a>
          <a href={`tel:+${WHATSAPP_NUMBER}`}>Llámanos: +52 477 137 6775</a>
          <a href="mailto:Manriquez010@outlook.com">Manriquez010@outlook.com</a>
          <a href="https://www.facebook.com/100064161546206" target="_blank" rel="noreferrer">Encuéntranos en Facebook ↗</a>
        </address>
      </section>
      <nav aria-label="Enlaces del pie de página">
        <h2>Sigue explorando</h2>
        <a href="/#catalogo">Explorar el catálogo completo</a>
        <a href="/libros-raros/">Libros con historia</a>
        <button type="button" data-analytics="affiliate_open" onClick={onAffiliates}>Programa de afiliados</button>
      </nav>
    </div>
    {developerState&&<div className="developer-analytics-control"><span>Modo desarrollador · {recording?(analyticsScope()==='developer'?'Tus pruebas se registran por separado':'Sesión vencida. Abre de nuevo la tienda desde el agente vendedor.'):'Tus visitas y búsquedas no se registran'}</span><label><input type="checkbox" checked={recording} onChange={event=>{setDeveloperAnalyticsRecording(event.target.checked);setDeveloperState(event.target.checked?'recording':'paused');}}/> Registrar mis pruebas</label></div>}
    <Policies/><p className="footer-signoff">Libros que vuelven a encontrarte · Envíos a todo México</p>
  </footer>;
}
