import type {Item,Plan} from './model'
import {add} from './model'
export type Purchase = {
  id:string, created_at?:string, account_id:string, posted_date:string, amount:number|string, payee:string|null, raw_description?:string,
  pending:boolean, parent_transaction_id:string|null, is_income:boolean, is_transfer:boolean, transfer_pair_id?:string|null,
  pfc_primary?:string|null, pfc_detailed?:string|null, manually_categorized?:boolean, categorized_by?:string|null,
  categories?:{name?:string,kind?:string}|null
}
type Override={cat:number,excluded:boolean}
export type Settings = Omit<Plan,'items'> & {
  start:string,items:Item[],matches:Record<string,string>,overrides:Record<string,Override>
}
export function label(t:Purchase){return (t.payee||t.raw_description||'Purchase').trim().slice(0,70)||'Purchase'}
export const isBank=(s:string)=>s.startsWith('bank:')
export function merchantKey(t:Purchase){
  const s=t.payee?.trim().toLowerCase().replace(/\s+/g,' ')||''
  // Avoid learning a generic fallback or a truncated merchant.
  return s.length>=2&&s.length<=70&&!/^(unknown|purchase|transaction|debit|credit|payment|check|pos|transfer|deposit|other)$/.test(s)?'merchant:'+s:''
}
function byName(category:string){
  if(/^(dining out|coffee|restaurants?|fast food)$/.test(category))return 3
  if(/^(gas|fuel|gasoline)$/.test(category))return 1
  if(/^(kids|childcare|school)( |$)/.test(category))return 2
  if(category==='groceries')return 0
  if(/^(shopping|clothing|general merchandise)$/.test(category))return 7
  if(/^(medical|pharmacy|health|dental)$/.test(category))return 8
  if(/^(entertainment|hobbies|streaming)$/.test(category))return 9
  return 6
}
function sourceDecision(t:Purchase){
  const old=byName(t.categories?.name?.toLowerCase()||'')
  if(t.manually_categorized||t.categorized_by==='learned')return {cat:old,why:'Saved category in Family Budget'}
  const pc=t.pfc_detailed?.toUpperCase()||''
  const tagged=(cat:number,why:string)=>({cat,why:'Feed detail · '+why})
  if(pc==='TRANSPORTATION_GAS')return tagged(1,'Fuel')
  if(pc.endsWith('_CONVENIENCE_STORES'))return tagged(6,'Convenience store. Fuel is unconfirmed.')
  if(pc==='FOOD_AND_DRINK_GROCERIES'&&/\b(wal[- ]?mart|target|costco|sam.s club)\b/i.test(label(t)))
    return {cat:7,why:'Mixed retailer · check the grocery portion'}
  if(pc==='FOOD_AND_DRINK_GROCERIES')return tagged(0,'Groceries')
  if(/^FOOD_AND_DRINK_(RESTAURANT|FAST_FOOD|COFFEE|OTHER_FOOD_AND_DRINK)/.test(pc))return tagged(3,'Food or drinks')
  if(/^(GENERAL_SERVICES_CHILDCARE|EDUCATION_PRIMARY_AND_SECONDARY_SCHOOLS)$/.test(pc))return tagged(2,'Childcare or school')
  if(pc.startsWith('MEDICAL_'))return tagged(8,'Health')
  if(pc.startsWith('GENERAL_MERCHANDISE_'))return tagged(7,'Retail purchase. The receipt may include several categories.')
  if(pc.startsWith('ENTERTAINMENT_'))return tagged(9,'Entertainment')
  if(/walmart|target|costco|sam.s club/i.test(label(t)))return {cat:7,why:'Mixed retailer · contents unknown'}
  if(old===1&&pc)return {cat:6,why:'Fuel is unconfirmed'}
  return {cat:old,why:old===6?'No reliable category':'Family Budget category'}
}
export function classify(t:Purchase){return sourceDecision(t).cat}

function outside(t:Purchase,amount:number){
  const name=label(t),kind=t.categories?.kind,pc=t.pfc_detailed||'',group=t.pfc_primary
  if(t.is_income||kind==='income'||group==='INCOME'||pc.startsWith('INCOME_'))return 'Income'
  if(kind==='fixed')return 'Fixed bill'
  if(/credit card payment|cardmember payment|payment thank you|autopay payment/i.test(name)||pc==='LOAN_PAYMENTS_CREDIT_CARD_PAYMENT')return 'Card or bill payment'
  if(t.transfer_pair_id||/online banking transfer/i.test(name)||/^TRANSFER_OUT_(SAVINGS|ACCOUNT_TRANSFER|INVESTMENT_AND_RETIREMENT_FUNDS)$/.test(pc))return 'Account movement'
  if(t.is_transfer||kind==='transfer'||group?.startsWith('TRANSFER_')||pc.startsWith('TRANSFER_')||
    /^(temporary credit|payment from |zelle |money sent |money received )/i.test(name))return amount<0?'Incoming transfer or adjustment':'Check transfer'
  if(amount<0&&!pc&&!t.categories?.name)return 'Unidentified credit'
  return ''
}

export function feed(rows:Purchase[],cfg:Settings,through:string){
  const posted=new Map<string,Purchase>()
  for(const r of rows)if(!posted.has(r.id)||!r.pending)posted.set(r.id,r)
  const items:Item[]=[],excluded:Item[]=[],hints:Record<string,string>={}
  const parents=new Set(rows.map(r=>r.parent_transaction_id).filter(Boolean))
  for(const t of posted.values()){
    if(t.posted_date<cfg.start||t.posted_date>through||parents.has(t.id))continue
    const amount=Math.round(Number(t.amount)*100),name=label(t),key='bank:'+t.id
    if(t.amount==null||String(t.amount).trim()===''||!Number.isSafeInteger(amount))throw Error('A checking amount could not be read. Review the bank feed.')
    
    if(amount>0)for(const b of cfg.bills){
      const patterns=cfg.matches?.[b.id.split('~')[0]]?.split('|')
      if(b.amount!==amount||!patterns||!patterns.some(k=>k&&name.toLowerCase().includes(k.toLowerCase())))continue
      if(b.when&&(t.posted_date<add(b.when,-20)||t.posted_date>add(b.when,15)))continue
      if(!b.when&&t.posted_date.slice(0,7)!==b.cycle)continue
      if(!hints[b.id]||!t.pending)hints[b.id]=(t.pending?'Pending':'Posted')+' bank match on '+t.posted_date+'. Verify the bill month and provider credit.'
    }
    const choice=cfg.overrides?.[key],reason=amount===0?'Zero amount':outside(t,amount)
    const merchant=reason?'':merchantKey(t),rule=merchant?cfg.merchantRules?.[merchant]:undefined
    const learned=rule&&(rule.after&&t.created_at?Date.parse(t.created_at)>Date.parse(rule.after):t.posted_date>=rule.from)?rule.cat:undefined
    const fallback=sourceDecision(t)
    const cat=choice?.cat??learned??(reason?6:fallback.cat)
    const ignored=choice?.excluded??!!reason
    const review=!choice&&reason==='Check transfer'
    const why=choice?(ignored?'Excluded by household':'Household choice'):reason||(learned!=null?'Shared merchant rule':fallback.why)
    const row:Item={id:key,name,amount,date:t.posted_date,cat,state:ignored?'ignore':t.pending?'pending':'posted',
      bankPending:t.pending,multi:t.pfc_detailed?.endsWith("_SUPERSTORES"),resolved:!!choice||learned!==undefined,merchant,review,why,note:'Linked checking · '+(t.pending?'Pending. Amount and date can change.':'Posted.')+' '+why}
    // Excluded entries remain inspectable and reversible, without becoming purchases.
    if(ignored&&reason)excluded.push(row)
    else items.push(row)
  }
  return {items,excluded,hints}
}
export function forStorage(p:Plan,base:Settings,bank:Item[]):Settings {
  const overrides={...base.overrides},fresh=new Map(bank.map(i=>[i.id,i]))
  for(const i of p.items){
    if(!isBank(i.id))continue
    const r=fresh.get(i.id)
    if(r&&(r.cat!==i.cat||r.state!==i.state||!!r.review!==!!i.review||i.pinned))overrides[i.id]={cat:i.cat,excluded:i.state==='ignore'}
  }
  return {...base,payday:p.payday,names:p.names,goals:p.goals,limits:p.limits,weekly:p.weekly,merchantRules:p.merchantRules,
    checked:p.checked,bills:p.bills,overrides,items:p.items.filter(i=>!isBank(i.id))}
}
