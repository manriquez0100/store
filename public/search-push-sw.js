self.addEventListener('push',event=>{
  let data={};try{data=event.data?.json()||{};}catch{}
  const url=data?.data?.link;
  if(!url)return;
  const target=new URL(url,self.location.origin);
  if(target.origin!==self.location.origin||target.pathname!=='/mi-busqueda/')return;
  event.waitUntil(self.registration.showNotification('Los libros de la buena memoria',{
    body:data.data.body||'Tu búsqueda terminó. Consulta el resultado.',icon:'/favicon.ico',tag:'busqueda-'+(data.data.requestId||''),data:{url:target.href}
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const url=event.notification.data?.url;
  if(url)event.waitUntil(self.clients.openWindow(url));
});
