const key='lbm-developer-analytics-v1';
const eventName='lbm-developer-analytics-changed';
const tokenKey='lbm-developer-session-v1';
type State='paused'|'recording';

export function developerAnalyticsState():State|null{
  try{const value=localStorage.getItem(key);return value==='paused'||value==='recording'?value:null;}
  catch{return null;}
}

export function initializeDeveloperAnalytics(){
  const url=new URL(location.href);
  const requested=url.searchParams.get('modo_desarrollador')==='1';
  const token=url.searchParams.get('developer_session');
  const local=url.hostname==='localhost'||url.hostname==='127.0.0.1';
  if(!requested&&!local&&!token)return;
  try{localStorage.setItem(key,developerAnalyticsState()??'paused');}catch{/* Browser storage may be disabled. */}
  if(token&&/^\d{10}\.[a-f0-9]{64}$/.test(token)){try{localStorage.setItem(tokenKey,token);}catch{/* Storage may be disabled. */}}
  if(requested||token){
    url.searchParams.delete('modo_desarrollador');
    url.searchParams.delete('developer_session');
    history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  }
}

export function setDeveloperAnalyticsRecording(recording:boolean){
  try{localStorage.setItem(key,recording?'recording':'paused');}catch{/* Browser storage may be disabled. */}
  dispatchEvent(new Event(eventName));
}

export function analyticsScope():null|'customer'|'developer'{
  const state=developerAnalyticsState();
  if(state==='paused')return null;
  if(state==='recording'){
    const token=developerSessionToken();
    const expiry=Number(token.split('.')[0]);
    return Number.isFinite(expiry)&&expiry*1000>Date.now()?'developer':null;
  }
  return 'customer';
}

export function developerSessionToken(){try{return localStorage.getItem(tokenKey)||'';}catch{return '';}}

export const developerAnalyticsChanged=eventName;
