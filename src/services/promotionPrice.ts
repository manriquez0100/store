import type { Book } from '../types';
export const CHRISTMAS_ID='christmas-2026';
export const CHRISTMAS_START='2026-12-07T00:00:00-06:00';
export const CHRISTMAS_END='2026-12-21T00:00:00-06:00';
export function christmasActive(now=Date.now()){return now>=Date.parse(CHRISTMAS_START)&&now<Date.parse(CHRISTMAS_END);}
export function applyPromotion(book:Book, now=Date.now()):Book{
  const regular=book.regularPrice??book.price,p=book.promotionPrice;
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
  return `${offer.countdown}. Vigente hasta el ${date} (hora de México).`;
}
