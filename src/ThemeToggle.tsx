import { useEffect, useState } from 'react';

export function ThemeToggle() {
  const [dark,setDark]=useState(()=>{
    try { const saved=localStorage.getItem('lbm-theme');return saved?saved==='dark':matchMedia('(prefers-color-scheme: dark)').matches; }
    catch { return false; }
  });
  useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';},[dark]);
  function toggle(){const next=!dark;setDark(next);try{localStorage.setItem('lbm-theme',next?'dark':'light');}catch{/* preference remains available for this visit */}}
  return <button className="theme-toggle" type="button" role="switch" aria-checked={dark} aria-label="Modo oscuro" onClick={toggle}>
    <span aria-hidden="true">{dark?'☾':'☀'}</span><span>{dark?'Oscuro':'Claro'}</span><i aria-hidden="true"/></button>;
}
