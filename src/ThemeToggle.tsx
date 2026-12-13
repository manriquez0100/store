import { useEffect, useState } from 'react';

export function ThemeToggle() {
  const [dark,setDark]=useState(()=>{
    try { const saved=localStorage.getItem('lbm-theme');return saved?saved==='dark':matchMedia('(prefers-color-scheme: dark)').matches; }
    catch { return false; }
  });
  useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';},[dark]);
  function toggle(){const next=!dark;setDark(next);try{localStorage.setItem('lbm-theme',next?'dark':'light');}catch{/* preference remains available for this visit */}}
  return <button className="theme-toggle" type="button" role="switch" aria-checked={dark} aria-label="Modo oscuro" onClick={toggle}>
    <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {dark ? <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></> : <path d="M20.8 14.4A9 9 0 0 1 9.6 3.2a9 9 0 1 0 11.2 11.2Z"/>}
    </svg></button>;
}
