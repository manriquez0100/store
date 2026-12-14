import { useEffect, useRef, useState } from 'react';
import './customerStories.css';

const post = 'https://www.facebook.com/permalink.php?story_fbid=pfbid0nkvbGm8AZw6RNsdzTFBvnajFMc1SVy1BLE8mnnKJk3SPjWbnPtz6dMmwLFvhzS7Cl&id=100064161546206';
// Public comment excerpts and their original profile photos, reviewed December 2026.
const stories = [
  { name: 'Arturo Gallegos', photo: 'arturo.jpg', quote: 'Estoy muy contento con el servicio', comment: '1555006132707745', date: '12 de junio de 2026' },
  { name: 'Vanessa Sanchez Cruz', photo: 'vanessa.avif', quote: 'Excelente servicio.', comment: '1211155737637582', date: '13 de mayo de 2026' },
  { name: 'Mónica Hernández', photo: 'monica.jpg', quote: 'Son muy pacientes', comment: '659668975011781', date: '19 de marzo de 2022' },
  { name: 'Maria Dolores Perez Lopez', photo: 'maria-dolores.jpg', quote: 'me consiguieron el libro que quería', comment: '581213812857298', date: '20 de noviembre de 2021' },
  { name: 'Jjesus Gomez Gonzalez', photo: 'jjesus.avif', quote: 'obtuve el libro que buscaba', comment: '831313206734235', date: '26 de octubre de 2025' },
];

export function CustomerStories() {
  const [index, setIndex] = useState(0);
  const [paused,setPaused]=useState(()=>typeof window==='undefined'||window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hover,setHover]=useState(false);
  useEffect(()=>{
    if(paused||hover)return;
    const timer=window.setInterval(()=>{if(!document.hidden)setIndex(i=>(i+1)%stories.length);},11000);
    return ()=>window.clearInterval(timer);
  },[paused,hover]);
  const touch = useRef<number | null>(null);
  const story = stories[index];
  const move = (step: number) => {setPaused(true);setIndex(current => (current + step + stories.length) % stories.length);};
  return <section onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} onFocus={e=>{if(e.target.matches(':focus-visible'))setPaused(true);}} className="customer-stories" aria-labelledby="customer-stories-title" aria-roledescription="carrusel">
    <div className="customer-stories-heading"><div><p className="eyebrow">Historias al otro lado del libro</p><h2 id="customer-stories-title">Nuestros lectores hablan</h2></div><p>La búsqueda termina cuando el libro llega a tus manos. Estas son algunas voces de nuestra comunidad en Facebook.</p></div>
    <div className="customer-story-stage" onTouchStart={event=>{touch.current=event.touches[0].clientX;}} onTouchEnd={event=>{if(touch.current!==null){const delta=event.changedTouches[0].clientX-touch.current;if(Math.abs(delta)>50)move(delta<0?1:-1);}touch.current=null;}}>
      <article className="customer-story" key={story.comment} aria-roledescription="diapositiva" aria-label={`${index+1} de ${stories.length}`}>
        <span className="customer-quote-mark" aria-hidden="true">“</span><p className="customer-story-source">Compartido en Facebook</p>
        <blockquote><p>«{story.quote}»</p></blockquote>
        <div className="customer-story-person"><img src={`/images/customers/${story.photo}`} alt={`Foto de perfil de ${story.name}`} width="48" height="48" loading="lazy"/><div><strong>{story.name}</strong><span>{story.date}</span></div></div>
        <a href={`${post}&comment_id=${story.comment}`} target="_blank" rel="noreferrer">Leer comentario completo en Facebook ↗</a><small>Extracto del comentario original.</small>
      </article>
    </div>
    <div className="customer-carousel-controls"><button type="button" aria-label="Experiencia anterior" onClick={()=>move(-1)}>←</button><button type="button" aria-label={paused?'Reproducir testimonios':'Pausar testimonios'} onClick={()=>setPaused(!paused)}>{paused?'▶':'Ⅱ'}</button><span aria-live={paused?'polite':'off'}>{index+1} / {stories.length}</span><button type="button" aria-label="Experiencia siguiente" onClick={()=>move(1)}>→</button></div>
    <a className="customer-stories-all" href={post} target="_blank" rel="noreferrer">Conoce más experiencias y comparte la tuya ↗</a>
  </section>;
}

