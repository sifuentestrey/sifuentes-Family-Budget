// A successful upstream check says when the app polled, not when a bank
// updated each transaction. A quiet account can still be up to date.
export type FeedStatus={last:string|null,warning:string,running:boolean}
export type Source={id:string,status:string}
export type Log={status:string,started_at:string,finished_at:string|null}
export function freshness(sources:Source[],logs:Log[][],now:number):FeedStatus {
  if(!sources.length)return {last:null,warning:'No checking connection found.',running:false}
  let warning='',running=false
  const successes:number[]=[]
  for(const [n,source] of sources.entries()){
    const list=logs[n]||[],latest=list[0],ok=list.find(l=>l.status==='success'&&l.finished_at)
    const time=Date.parse(ok?.finished_at||'')
    if(Number.isFinite(time)&&time<=now+60000)successes.push(time)
    if(source.status==='login_required')return {last:null,warning:'Reconnect checking in Family Budget.',running:false}
    if(source.status!=='good'||latest?.status==='error')warning='The last import failed.'
    if(latest?.status==='running'){
      if(now-Date.parse(latest.started_at)>10*60_000)warning='An import has stalled.'
      else running=true
    }
  }
  const last=successes.length===sources.length?Math.min(...successes):null
  if(!warning&&last==null)warning='Import time unavailable.'
  if(!warning&&last!=null&&now-last>150*60_000)warning='Checking updates are running late.'
  return {last:last==null?null:new Date(last).toISOString(),warning,running}
}
export function syncResult(result:unknown){
  const list=(result as {synced?:{error?:unknown,added?:number,modified?:number,removed?:number}[]})?.synced
  if(!Array.isArray(list)||!list.length||list.some(s=>!s||s.error!=null||![s.added,s.modified,s.removed].every(v=>Number.isInteger(v)&&Number(v)>=0)))
    throw Error('Unable to confirm all imports. Check your connection in Family Budget.')
  return list.some(s=>s.added||s.modified||s.removed)?'Updates received':'No new changes from the feed'
}
export function clock(s:string){
 return new Date(s).toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' CT'
}
