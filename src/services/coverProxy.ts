let configuration:Promise<string|null>|undefined;
export async function coverProxyUrl(imageUrl:string):Promise<string|null>{
  configuration??=fetch('/payments-config.json',{cache:'no-store',signal:AbortSignal.timeout(5000)}).then(async r=>{
    if(!r.ok)return null;
    const data=await r.json(),url=new URL(data.apiBase);
    return url.protocol==='https:'&&url.hostname.endsWith('.workers.dev')&&!url.username&&!url.password&&url.pathname==='/'?url.origin:null;
  }).catch(()=>{configuration=undefined;return null;});
  const base=await configuration;
  return base?`${base}/catalog/cover?url=${encodeURIComponent(imageUrl)}`:null;
}
