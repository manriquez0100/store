import {postCatalogAnalytics,trackCatalogEvent} from './catalogAnalytics';
import {observeDeepSearchRequests} from './deepSearch';
import {analyticsScope,developerAnalyticsChanged} from './developerAnalytics';
import {layoutVariant} from './layoutExperiment';

type Page='home'|'search'|'book'|'cart'|'offers';
type Fields={bookId?:string;bookTitle?:string;query?:string;orderId?:string;count?:number;resultCount?:number;depth?:number;method?:'mercadopago'|'oxxo_transfer';sort?:string;reason?:string;control?:string;area?:string};
type Event=Fields&{action:string;page:Page;at:string};
type Session={sessionId:string;startedAt:string;lastAt:number;device:string;referral:string;variant:'dense'|'editorial'};
type Batch=Omit<Session,'lastAt'>&{batchId:string;events:Event[]};
const key='lbm-store-activity-v1';
let session:Session|undefined,queue:Batch[]=[],pending:Event[]=[],sending=false,started=false;
let lastPage='',lastPageAt=0;
function page():Page{return location.hash==='#/carrito'?'cart':location.pathname.startsWith('/libro/')?'book':location.pathname.startsWith('/ofertas-navidenas')?'offers':new URLSearchParams(location.search).has('buscar')?'search':'home';}
function persist(){try{sessionStorage.setItem(key,JSON.stringify({session,queue:queue.slice(-5),pending:pending.slice(-20)}));}catch{/* Private browsing must still work. */}}
function current(){
  if(!session||Date.now()-session.lastAt>1800000||Date.now()-Date.parse(session.startedAt)>86400000){
    while(session&&pending.length)pack();
    let host='';try{host=new URL(document.referrer).hostname;}catch{/* Direct visit. */}
    const referral=/facebook\.com$|fb\.com$/.test(host)?'facebook':/instagram\.com$/.test(host)?'instagram':/google\./.test(host)?'google':host?'other':'direct';
    session={sessionId:crypto.randomUUID(),startedAt:new Date().toISOString(),lastAt:Date.now(),device:innerWidth<640?'mobile':innerWidth<1024?'tablet':'desktop',referral,variant:layoutVariant()};
  }
  session.lastAt=Date.now();session.variant=layoutVariant();return session;
}
function pack(){if(!pending.length||!session)return;const {lastAt:_,...metadata}=session;queue.push({...metadata,batchId:crypto.randomUUID(),events:pending.splice(0,20)});queue=queue.slice(-5);persist();}
export async function flushStoreActivity(){
  if(!analyticsScope()){queue=[];pending=[];persist();return;}
  if(sending)return;
  pack();if(!queue.length)return;sending=true;
  try{while(queue.length){const batch=queue[0];if(!await postCatalogAnalytics('/catalog/activity',batch))break;queue=queue.filter(item=>item.batchId!==batch.batchId);persist();}}
  catch{/* Keep the same batch ID for the next retry. */}finally{sending=false;}
}
export function trackStoreAction(action:string,fields:Fields={}){
  if(!analyticsScope())return;
  try{
    current();pending.push({action,page:page(),at:new Date().toISOString(),...fields,...(fields.bookTitle?{bookTitle:fields.bookTitle.slice(0,200)}:{}),...(fields.query?{query:fields.query.slice(0,200)}:{})});
    persist();
    if(pending.length>=20||['mp_continue','checkout_requested','checkout_ready','oxxo_ticket_open'].includes(action))void flushStoreActivity();
  }catch{/* Metrics never interrupt a customer action. */}
}
export function trackStorePage(){
  // The route key is used only for deduplication; URLs and form data are never sent.
  const route=location.pathname+location.hash+new URLSearchParams(location.search).get('buscar');
  if(route===lastPage&&Date.now()-lastPageAt<1500)return false;
  lastPage=route;lastPageAt=Date.now();trackStoreAction('page_view');return true;
}
function controlOf(element:HTMLElement){
  const explicit=element.dataset.analytics;if(explicit)return explicit;
  const mapped:Record<string,string>={'search-submit':'catalog_search','world-search-submit':'deep_search_open','product-add':'cart_add','remove-book':'cart_remove','header-cart':'cart_view','cart-pay':'checkout_open','mp-cart':'checkout_open','purchase-oxxo':'checkout_open','header-tracking':'order_tracking_open'};
  for(const [name,control] of Object.entries(mapped))if(element.classList.contains(name))return control;
  if(element.classList.contains('theme-toggle'))return 'theme_toggle';
  if(element.matches('a')){
    try{const url=new URL((element as HTMLAnchorElement).href);if(url.hostname==='wa.me'||url.hostname.endsWith('.whatsapp.com'))return 'whatsapp_open';if(url.hostname.includes('mercadopago.com'))return 'mp_continue';if(url.pathname.startsWith('/libro/'))return 'book_open';}catch{/* Invalid link. */}
    return 'other_link';
  }
  return 'other_button';
}
export function startStoreActivity(){
  if(started)return;started=true;
  if(!analyticsScope()){try{sessionStorage.removeItem(key);}catch{/* Storage may be disabled. */}}
  else try{const saved=JSON.parse(sessionStorage.getItem(key)||'null');if(saved?.session&&Array.isArray(saved.queue)&&Array.isArray(saved.pending)){session=saved.session;queue=saved.queue.slice(-5);pending=saved.pending.slice(-20);}}catch{/* Empty or unavailable storage. */}
  addEventListener(developerAnalyticsChanged,()=>{
    session=undefined;queue=[];pending=[];lastPage='';lastPageAt=0;
    try{sessionStorage.removeItem(key);}catch{/* Storage may be disabled. */}
    if(analyticsScope())trackStorePage();
  });
  observeDeepSearchRequests(notice=>{
    trackCatalogEvent({kind:'search',query:notice.query,origin:'deep',outcome:notice.outcome});
    trackStoreAction(notice.outcome==='accepted'?'deep_search_requested':'deep_search_blocked',{query:notice.query,reason:notice.reason});
  });
  document.addEventListener('click',event=>{
    const target=event.target instanceof Element?event.target.closest<HTMLElement>('button,a,[role="button"]'):null;if(!target)return;
    const control=controlOf(target),parent=target.closest<HTMLElement>('[data-analytics-area]');
    const area=parent?.dataset.analyticsArea|| (target.closest('header')?'header':target.closest('footer')?'footer':target.closest('.mp-modal')?'payment':'other');
    trackStoreAction('ui_click',{control,area});
    if(['whatsapp_open','mp_continue','ticket_copy','ticket_download','book_card_copy','book_card_download','gallery_next','gallery_previous','deep_search_cancel','deep_search_open','affiliate_open','order_tracking_open'].includes(control))trackStoreAction(control,{orderId:target.dataset.analyticsOrder});
  },{capture:true});
  let scrollKey='',depth=0;
  addEventListener('scroll',()=>{
    const route=location.pathname+location.search+location.hash;if(scrollKey!==route){scrollKey=route;depth=0;}
    const max=document.documentElement.scrollHeight-innerHeight;if(max<100)return;
    const next=Math.min(100,Math.floor((scrollY+5)/max*4)*25);if(next>depth){depth=next;trackStoreAction('scroll_depth',{depth});}
  },{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')void flushStoreActivity();});
  addEventListener('pagehide',()=>{void flushStoreActivity();});
  setInterval(()=>{void flushStoreActivity();},60000);
}
