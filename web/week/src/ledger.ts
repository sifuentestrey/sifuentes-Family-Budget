import type {Item,Plan} from './model'
import {add} from './model'
export type Purchase = {id:string,account_id:string,posted_date:string,amount:number|string,payee:string|null,raw_description?:string,pending:boolean,parent_transaction_id:string|null,is_income:boolean,is_transfer:boolean,categories?:{name?:string,kind?:string}|null}
export type Settings = Omit<Plan,'items'> & {
  start:string,items:Item[],matches:Record<string,string>,overrides:Record<string,{cat:number,excluded:boolean}>
}
export function label(t:Purchase){return (t.payee||t.raw_description||'Purchase').trim().slice(0,70)}
export function classify(t:Purchase){
  const category=t.categories?.name?.toLowerCase()||''
  if(['dining out','coffee','restaurants','fast food'].includes(category))return 3
  if(['gas','fuel','gasoline'].includes(category))return 1
  if(/^(kids|childcare|school)( |$)/.test(category))return 2
  if(/walmart|target|costco|sam.s club/i.test(label(t)))return 6
  if(category==='groceries')return 0
  return 6
}
export const isBank=(s:string)=>s.startsWith('bank:')
export function feed(rows:Purchase[],cfg:Settings,through:string){
  // Rebuild every time from the bank's current rows. Never append a second
  // bank ledger to settings, or guess a match from merchant + amount.
  const posted=new Map<string,Purchase>()
  for(const r of rows)if(!posted.has(r.id)||!r.pending)posted.set(r.id,r)
  const items:Item[]=[],hints:Record<string,string>={}
  const parents=new Set(rows.map(r=>r.parent_transaction_id).filter(Boolean))
  for(const t of posted.values()){
    if(t.posted_date<cfg.start||t.posted_date>through||parents.has(t.id))continue
    const amount=Math.round(Number(t.amount)*100),name=label(t),key='bank:'+t.id
    if(!Number.isSafeInteger(amount)||!amount)continue
    if(amount>0)for(const b of cfg.bills){
      const patterns=cfg.matches?.[b.id.split('~')[0]]?.split('|')
      if(b.amount!==amount||!patterns||!patterns.some(k=>name.toLowerCase().includes(k.toLowerCase())))continue
      if(b.when&&(t.posted_date<add(b.when,-20)||t.posted_date>add(b.when,15)))continue
      if(!b.when&&t.posted_date.slice(0,7)!==b.cycle)continue
      if(!hints[b.id]||!t.pending)hints[b.id]=(t.pending?'Pending':'Posted')+' bank match on '+t.posted_date+'. Verify the bill month and provider credit.'
    }
    if(t.is_transfer||t.is_income||['fixed','income','transfer'].includes(t.categories?.kind??'')||
      /credit card payment|cardmember payment|payment thank you|autopay payment|online banking transfer/i.test(name))continue
    const choice=cfg.overrides?.[key]
    items.push({id:key,name,amount,date:t.posted_date,cat:choice?.cat??classify(t),state:choice?.excluded?'ignore':t.pending?'pending':'posted',note:'Linked checking · '+(t.pending?'Pending':'Posted')+'. The bank controls the date, amount and posting status.'})
  }
  return {items,hints}
}
export function forStorage(p:Plan,base:Settings,bank:Item[]):Settings {
  const overrides={...base.overrides},fresh=new Map(bank.map(i=>[i.id,i]))
  for(const i of p.items){
    if(!isBank(i.id))continue
    const r=fresh.get(i.id)
    if(r&&(r.cat!==i.cat||r.state!==i.state))overrides[i.id]={cat:i.cat,excluded:i.state==='ignore'}
  }
  return {...base,names:p.names,goals:p.goals,limits:p.limits,checked:p.checked,bills:p.bills,overrides,items:p.items.filter(i=>!isBank(i.id))}
}
