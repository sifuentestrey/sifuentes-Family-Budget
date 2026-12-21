import type {Policy} from './payday'
import {z} from 'zod'
const date=z.string().regex(/^\d{4}-\d\d-\d\d$/).refine(s=>Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s)
const id=z.string().min(1).max(90)
const amt=z.number().int().min(0).max(999999999)
const label=z.string().trim().min(1).max(70)
export const buckets=['Groceries','Gas','Kids & school','Eating out','Personal 1','Personal 2','Other','Shopping','Health','Entertainment'] as const
export const status=['check','sent','planned','done','skip'] as const
export const billSchema=z.object({id,earlyCheck:date.optional(),paySlot:date.optional(),source:z.enum(['checking','other','note']).optional(),cleared:amt.optional(),sentState:z.enum(['included','reserve','check']).optional(),name:label,when:date.nullable(),amount:amt.nullable(),by:label,stage:z.enum(status),note:z.string().max(600),monthly:z.boolean(),estimate:z.boolean(),priority:z.boolean(),cycle:z.string().regex(/^\d{4}-\d\d$/)})
export const itemSchema=z.object({id,name:label,date,amount:z.number().int().min(-999999999).max(999999999),cat:z.number().int().min(0).max(9),resolved:z.boolean().optional(),multi:z.boolean().optional(),fromChecking:z.boolean().optional(),bankPending:z.boolean().optional(),merchant:z.string().optional(),why:z.string().optional(),review:z.boolean().optional(),pinned:z.boolean().optional(),state:z.enum(['pending','posted','ignore']),note:z.string().max(200)})
export const goalSchema=z.object({id,name:label,amount:amt.nullable(),baseline:amt.nullable(),rate:z.number().min(0).max(100).nullable(),note:z.string().max(380),asof:date.nullable(),savings:z.boolean()})
export const model=z.object({names:z.tuple([label,label]),snapshot:date,items:z.array(itemSchema).max(4000),bills:z.array(billSchema).max(1800),goals:z.array(goalSchema).max(40),limits:z.record(date,z.array(amt.nullable()).length(6)),weekly:z.record(date,amt.nullable()).optional(),merchantRules:z.record(z.string(),z.object({cat:z.number().int().min(0).max(9),from:date,after:z.string().optional()})).optional(),checked:z.record(date,z.boolean())})
export type Plan=z.infer<typeof model>&{payday?:Policy,start?:string}
export type Bill=z.infer<typeof billSchema>
export type Item=z.infer<typeof itemSchema>
export type Goal=z.infer<typeof goalSchema>
export const uid=()=>crypto.randomUUID()
export const categories=(p:Plan)=>buckets.map((b,i)=>i===4||i===5?p.names[i-4]:b)
export function today(){
  const a=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date())
  const g=(k:string)=>a.find(u=>u.type===k)!.value
  return g('year')+'-'+g('month')+'-'+g('day')
}
export const dt=(d:string)=>new Date(d+'T12:00:00Z')
export function add(d:string,n:number){let t=dt(d);t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)}
export const friday=(d:string)=>add(d,-((dt(d).getUTCDay()+2)%7))
export const short=(d:string)=>dt(d).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
export const span=(w:string)=>short(w)+' – '+(w.slice(0,7)===add(w,6).slice(0,7)?String(+add(w,6).slice(-2)):short(add(w,6)))
export const cash=(v:number|null)=>v==null?'To check':(v/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
export function cents(x:string){if(!x.trim())return null;if(!/^\d{1,7}(\.\d{0,2})?$/.test(x.trim()))throw Error('Enter a dollar amount like 12.50.');return Math.round(Number(x)*100)}
export const asInput=(v:number|null)=>v==null?'':String(Math.abs(v)/100)
export const sum=(a:Item[])=>a.reduce((n,i)=>n+i.amount,0)
export function stats(p:Plan,w:string){
  const rows=p.items.filter(i=>i.date>=w&&i.date<add(w,7)).sort((a,b)=>b.date.localeCompare(a.date))
  const posted=sum(rows.filter(i=>i.state==='posted'))
  const pending=sum(rows.filter(i=>i.state==='pending'&&i.amount>0))
  const creditWaiting=-sum(rows.filter(i=>i.state==='pending'&&i.amount<0))
  const review=rows.filter(i=>i.review&&i.state==='ignore'&&i.amount>0)
  const reserved=sum(review)
  const used=posted+pending+reserved
  const ceiling=p.checked[w]?p.weekly?.[w]??null:null
  // A credit can undo spending but never increase the shared limit.
  const left=ceiling==null?null:ceiling-Math.max(0,used)
  const spend=Array<number>(buckets.length).fill(0),hold=[...spend]
  for(const i of rows)if(i.state==='posted')spend[i.cat]+=i.amount;else if(i.state==='pending'&&i.amount>0)hold[i.cat]+=i.amount
  const carry=Array<number>(6).fill(0)
  let last=''
  for(const k of Object.keys(p.limits).sort()){
    if(k>=w||!p.checked[k])continue
    const paid=Array<number>(buckets.length).fill(0)
    for(const t of p.items)if(t.date>=k&&t.date<add(k,7)&&t.state!=='ignore'&&(t.state==='posted'||t.amount>0))paid[t.cat]+=t.amount
    p.limits[k].forEach((l,i)=>{
      if(last&&last.slice(0,7)!==k.slice(0,7))carry[i]=Math.min(0,carry[i])
      if(l!==null)carry[i]+=l-Math.max(0,paid[i])
      else carry[i]=Math.min(0,carry[i])
    })
    last=k
  }
  if(last&&last.slice(0,7)!==w.slice(0,7))carry.forEach((v,i)=>carry[i]=Math.min(v,0))
  const limits=p.limits[w]||Array<number|null>(6).fill(null)
  const caps=limits.map((x,i)=>x===null||!p.checked[w]?null:x+carry[i])
  return {rows,posted,pending,creditWaiting,spend,hold,limits,carry,caps,review,reserved,used,ceiling,left}
}
export function nextMonth(c:string){const t=dt(c+'-01');t.setUTCMonth(t.getUTCMonth()+1);return t.toISOString().slice(0,7)}
export function expand(bills:Bill[],date:string,throughDate=add(date,18)){
  const through=throughDate.slice(0,7)
  const result=[...bills];const roots=new Map<string,Bill>()
  for(const b of bills){const key=b.id.split('~')[0];const v=roots.get(key);if(!v||v.cycle<b.cycle)roots.set(key,b)}
  for(const [key,b] of roots){
    if(!b.monthly||b.cycle>=through)continue
    let cycle=nextMonth(b.cycle)
    const start=date.slice(0,7)
    if(cycle<start)cycle=start
    while(cycle<=through){
      const day=b.when?Math.min(+b.when.slice(-2),+add(nextMonth(cycle)+'-01',-1).slice(-2)):0
      result.push({...b,id:key+'~'+cycle,cycle,when:day?cycle+'-'+String(day).padStart(2,'0'):null,paySlot:undefined,earlyCheck:undefined,cleared:undefined,sentState:undefined,stage:'check',estimate:true,priority:false,note:'Monthly reminder. Check the new amount and date before marking it covered.'})
      cycle=nextMonth(cycle)
    }
  }
  return result
}
export function active(b:Bill){return b.stage!=='done'&&b.stage!=='skip'}
export function sortBills(a:Bill,b:Bill){
  return Number(active(b))-Number(active(a))||Number(b.priority)-Number(a.priority)||(a.when??a.cycle+'-32').localeCompare(b.when??b.cycle+'-32')||a.name.localeCompare(b.name)
}
export const statusText={check:'Check',sent:'Paid · verify',planned:'Planned',done:'Confirmed',skip:'Not due'}
export function recap(p:Plan,w:string,trust=true){
  const s=stats(p,w)
  const lines=categories(p).map((name,i)=>{
    const used=s.spend[i]+s.hold[i]
    return s.spend[i]||s.hold[i]?name+' · '+cash(used)+' recorded':''
  }).filter(Boolean)
  const first=trust&&s.left!=null?'Shared plan · '+cash(Math.abs(s.left))+(s.left>=0?' left':' over'):''
  return ['Our week • '+span(w),first,trust?'Includes pending purchases. Bank activity may lag.':'Incomplete activity. Check the bank before using these totals.',
    s.reserved?cash(s.reserved)+' held for transfers to check.':'',...lines,'What’s coming up that we should plan for?'].filter(Boolean).join('\n')
}
