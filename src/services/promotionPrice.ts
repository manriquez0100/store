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
