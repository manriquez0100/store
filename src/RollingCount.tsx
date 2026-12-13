import type {CSSProperties} from 'react';
import './rollingCount.css';
const digits=Array.from({length:20},(_,index)=>index%10);
export function RollingCount({value}:{value:number}){
  const formatted=value.toLocaleString('es-MX');
  return <b className="rolling-count" key={value} aria-label={formatted}>
    <span className="rolling-count-reels" aria-hidden="true">{Array.from(formatted).map((character,index)=>/\d/.test(character)?<span className="rolling-count-window" key={index}><span className="rolling-count-strip" style={{'--roll-end':`${-(10+Number(character))*1.25}em`,'--roll-delay':`${index*55}ms`} as CSSProperties}>{digits.map((digit,position)=><span key={position}>{digit}</span>)}</span></span>:<span className="rolling-count-separator" key={index}>{character}</span>)}</span>
  </b>;
}
