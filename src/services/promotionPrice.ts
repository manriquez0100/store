import type { Book } from '../types';
export const CHRISTMAS_ID='christmas-2026';
export const CHRISTMAS_START='2026-12-07T00:00:00-06:00';
export const CHRISTMAS_END='2026-12-21T00:00:00-06:00';
export function christmasActive(now=Date.now()){return now>=Date.parse(CHRISTMAS_START)&&now<Date.parse(CHRISTMAS_END);}
export function retailPrice(book:Partial<Book>,now=Date.now()){
  const regular=book.retailRegularPrice,sale=book.retailOfferPrice;
  if(Number.isFinite(regular)&&Number.isFinite(sale)&&sale!>0&&regular!>sale!&&Number.isFinite(Date.parse(book.retailOfferExpiresAt||''))){
    return now>=Date.parse(book.retailOfferStartedAt||'')&&now<Date.parse(book.retailOfferExpiresAt!)?sale!:regular!;
  }
  return book.regularPrice??book.price??0;
}
export function applyPromotion(book:Book, now=Date.now()):Book{
  const regular=retailPrice(book,now),p=book.promotionPrice;
  const active=christmasActive(now)&&book.promotionId===CHRISTMAS_ID&&book.promotionExpiresAt===CHRISTMAS_END&&book.promotionRegularPrice===regular&&(!book.promotionCostFloor||p!>=book.promotionCostFloor)&&Number.isInteger(p)&&p!>0&&p!<regular&&p!%100===99;
  return {...book,price:active?p!:regular,regularPrice:active?regular:undefined};
}
export function promotionDetails(book:Book, now=Date.now()){
  const current=applyPromotion(book,now);
  if(!current.regularPrice)return null;
  const savingCents=Math.round((current.regularPrice-current.price)*100);
  const percent=Math.floor(savingCents/Math.round(current.regularPrice*100)*100);
  return {current,percent,saving:savingCents/100};
}

// Supplier comparisons and the Christmas campaign are independent. The retail
// price already includes our markup; never reapply the supplier's percentage.
export function supplierOfferDetails(book:Book, now=Date.now()){
  if(book.retailOfferDisabled)return null;
  if(book.retailOfferExpiresAt){
    const start=Date.parse(book.retailOfferStartedAt||''),end=Date.parse(book.retailOfferExpiresAt),reference=book.retailRegularPrice||0;
    if(!Number.isFinite(start)||!Number.isFinite(end)||now<start||now>=end||reference<=(book.retailOfferPrice||0))return null;
    const current=applyPromotion(book,now),seconds=Math.max(0,Math.floor((end-now)/1000)),days=Math.floor(seconds/86400);
    const time=[Math.floor(seconds%86400/3600),Math.floor(seconds%3600/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
    return {reference,percent:Math.floor((reference-current.price)/reference*100),saving:reference-current.price,expiresAt:book.retailOfferExpiresAt,days:Math.ceil((end-now)/86400000),countdown:`Quedan ${days} días · ${time}`};
  }
  const reference=book.supplierListPrice??0;
  const base=book.regularPrice??book.price;
  const start=Date.parse(book.supplierOfferStartedAt??'');
  const end=Date.parse(book.supplierOfferExpiresAt??'');
  if(book.source!=='buscalibre'||!Number.isFinite(reference)||reference<=0||base!==book.supplierOfferPrice||!Number.isFinite(start)||!Number.isFinite(end)||start>now||end<=now||end<=start)return null;
  const current=applyPromotion(book,now),savingCents=Math.round((reference-current.price)*100);
  const percent=Math.floor(savingCents/Math.round(reference*100)*100);
  if(savingCents<=0||percent<1)return null;
  const days=Math.ceil((end-now)/86400000);
  return {reference,percent,saving:savingCents/100,expiresAt:book.supplierOfferExpiresAt!,days,countdown:`Esta oferta termina ${days===1?'en menos de 1 día':`en ${days} días`}`};
}

export function supplierOfferDeadline(book:Book, now=Date.now()){
  const offer=supplierOfferDetails(book,now);
  if(!offer)return '';
  const date=new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(offer.expiresAt));
  return `Esta promoción finaliza el ${date} (hora de México).`;
}
