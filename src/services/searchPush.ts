import {initializeApp,getApps} from 'firebase/app';
import {getMessaging,getToken,isSupported} from 'firebase/messaging';
import type {SearchAccess} from './worldSearch';
import {subscribeWorldPush} from './worldSearch';

export async function enableSearchPush(access:SearchAccess){
  if(!('serviceWorker' in navigator)||!('Notification' in window)||!await isSupported())throw new Error('Las notificaciones no están disponibles en este navegador. Guarda el enlace o registra tu WhatsApp.');
  const permission=await Notification.requestPermission();
  if(permission!=='granted')throw new Error('No se autorizó el aviso. Puedes seguir la búsqueda con tu enlace privado.');
  const config=await fetch('/firebase-config.json').then(response=>response.json());
  const push=await fetch('/search-push-config.json').then(response=>response.json());
  if(push.projectId!==config.projectId||!push.vapidKey)throw new Error('El aviso de búsqueda aún no está configurado. Guarda el enlace privado.');
  const app=getApps()[0]||initializeApp({...config,messagingSenderId:'76263447041',appId:'1:76263447041:web:e58a4dcf641b826c69fe00'});
  const worker=await navigator.serviceWorker.register('/search-push-sw.js');
  const token=await getToken(getMessaging(app),{serviceWorkerRegistration:worker,vapidKey:push.vapidKey});
  if(!token)throw new Error('No pudimos activar el aviso en este navegador. Guarda el enlace de seguimiento.');
  return subscribeWorldPush(access,token);
}
