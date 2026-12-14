import { useEffect, useRef, useState } from 'react';
import stories from './customerComments.json';
import {likeTestimonial,readTestimonialLikes} from './services/testimonialLikes';
import './customerStories.css';

const post = 'https://www.facebook.com/permalink.php?story_fbid=pfbid0nkvbGm8AZw6RNsdzTFBvnajFMc1SVy1BLE8mnnKJk3SPjWbnPtz6dMmwLFvhzS7Cl&id=100064161546206';

export function CustomerStories() {
  const [index, setIndex] = useState(0);
  const [paused,setPaused]=useState(()=>typeof window==='undefined'||window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hover,setHover]=useState(false);
  const [likes,setLikes]=useState<Record<string,number>>({});
  const [liked,setLiked]=useState<string[]>([]);
  const [likeError,setLikeError]=useState('');
  useEffect(()=>{void readTestimonialLikes().then(setLikes).catch(()=>{});},[]);
  useEffect(()=>{
    if(paused||hover)return;
    const timer=window.setInterval(()=>{if(!document.hidden)setIndex(i=>(i+1)%stories.length);},11000);
    return ()=>window.clearInterval(timer);
  },[paused,hover]);
  const touch = useRef<number | null>(null);
  const story = stories[index];
  async function addLike(){
    if(liked.includes(story.id))return;
    setLikeError('');
    try{
      await likeTestimonial(story.id);
      setLiked(current=>[...current,story.id]);
      setLikes(await readTestimonialLikes());
    }catch{setLikeError('No pudimos guardar tu me gusta. Inténtalo de nuevo.');}
  }
  const move = (step: number) => {setPaused(true);setIndex(current => (current + step + stories.length) % stories.length);};
  return <section onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)} onFocus={e=>{if(e.target.matches(':focus-visible'))setPaused(true);}} className="customer-stories" aria-labelledby="customer-stories-title" aria-roledescription="carrusel">
    <div className="customer-stories-heading"><div><p className="eyebrow">Historias al otro lado del libro</p><h2 id="customer-stories-title">Gracias por confiar en nosotros</h2></div><p>Comentarios de nuestra comunidad en Facebook.</p></div>
    <div className="customer-story-stage" onTouchStart={event=>{touch.current=event.touches[0].clientX;}} onTouchEnd={event=>{if(touch.current!==null){const delta=event.changedTouches[0].clientX-touch.current;if(Math.abs(delta)>50)move(delta<0?1:-1);}touch.current=null;}}>
      <article className="customer-story" key={story.id} aria-roledescription="diapositiva" aria-label={`${index+1} de ${stories.length}`}>
        <span className="customer-quote-mark" aria-hidden="true">“</span><p className="customer-story-source">Compartido en Facebook</p>
        <blockquote><p>«{story.quote}»</p></blockquote>
        <div className="customer-story-person">{story.photo?<img src={`/images/customers/${story.photo}`} alt={`Foto de perfil de ${story.name}`} width="48" height="48" loading="lazy"/>:<span className="customer-story-initial" aria-hidden="true">{story.name.charAt(0)}</span>}<div><strong>{story.name}</strong><span>{story.date}</span></div></div>
        <button type="button" className="customer-story-like" aria-label={`Me gusta el comentario de ${story.name}`} aria-pressed={liked.includes(story.id)} disabled={liked.includes(story.id)} onClick={()=>void addLike()}>♥ <span>{likes[story.id]||0}</span></button>
        <a href={post} target="_blank" rel="noreferrer">Ver publicación en Facebook ↗</a>{likeError&&<small role="alert">{likeError}</small>}
      </article>
    </div>
    <div className="customer-carousel-controls"><button type="button" aria-label="Experiencia anterior" onClick={()=>move(-1)}>←</button><button type="button" aria-label={paused?'Reproducir testimonios':'Pausar testimonios'} onClick={()=>setPaused(!paused)}>{paused?'▶':'Ⅱ'}</button><span aria-live={paused?'polite':'off'}>{index+1} / {stories.length}</span><button type="button" aria-label="Experiencia siguiente" onClick={()=>move(1)}>→</button></div>
    <a className="customer-stories-all" href={post} target="_blank" rel="noreferrer">Conoce más experiencias y comparte la tuya ↗</a>
  </section>;
}

