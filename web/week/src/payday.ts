import {add,dt,short,active,expand,sortBills,type Bill,type Item,type Plan} from './model'
export type Dollars=number|null
export type Cycle={
  amounts:Dollars[],approved:boolean,cushion:Dollars,saving:Dollars,other:Dollars,
  essentials?:number, forward?:number, memo?:string, monthly?:Dollars[], confirmedPay?:boolean, checkedPayroll?:string
}
export type Policy={
  anchor:string,moves:Record<string,string>,monthly:Dollars[],cycles:Record<string,Cycle>,
  foodNote?:string,mealsNote?:string,diningHistory?:number, orderCost?:number,
  splits?:Record<string,{groceries:number,total:number}>
}
export type Account={id:string,item_id:string|null,type:string,nickname:string,institution_name:string|null,
  current_balance:string|number|null,available_balance:string|number|null,updated_at:string}
export type Deposit={date:string,value:number}
export const emptyRates=():Dollars[]=>Array(6).fill(null)
export const policy=(p:Plan,asOf:string):Policy=>p.payday??{anchor:p.start??asOf,moves:{},monthly:emptyRates(),cycles:{}}
export const gap=(a:string,b:string)=>Math.round((dt(b).getTime()-dt(a).getTime())/86400000)
export const actual=(c:Policy,k:string)=>c.moves[k]||k
export function keyFor(c:Policy,date:string){
 let k=add(c.anchor,14*Math.floor(gap(c.anchor,date)/14))
 while(actual(c,k)>date)k=add(k,-14)
 while(actual(c,add(k,14))<=date)k=add(k,14)
 return k
}
export function period(c:Policy,k:string){
 const start=actual(c,k),next=actual(c,add(k,14)),end=add(next,-1)
 return {key:k,start,end,next,length:gap(start,next),label:short(start)+' – '+short(end)}
}
export type Period=ReturnType<typeof period>
export function forBill(c:Policy,b:Bill){
 if(b.paySlot)return b.paySlot
 if(!b.when)return keyFor(c,b.cycle+'-01')
 // Early bills go to the last check before the first. A manual assignment wins.
 const first=b.when.slice(0,7)+'-01'
 return keyFor(c,+b.when.slice(8)<=7?add(first,-1):b.when)
}
export const source=(b:Bill)=>b.source||'checking'
export function outstanding(b:Bill):Dollars{
 if(!active(b)||source(b)!=='checking')return 0
 if(b.amount==null)return null
 if(b.stage==='sent'&&b.sentState==='included')return 0
 return Math.max(0,b.amount-(b.cleared??0))
}
export function scheduled(p:Plan,c:Policy,k:string,now:string){
 const window=period(c,k),current=keyFor(c,now)
 const bills=expand(p.bills,p.start??now,add(window.end,36)).sort(sortBills)
 const assigned=bills.filter(b=>forBill(c,b)===k||(current===k&&active(b)&&forBill(c,b)<k))
 const early=current===k?bills.filter(b=>active(b)&&source(b)==='checking'&&b.earlyCheck&&b.earlyCheck<=window.end&&forBill(c,b)>k):[]
 const open=assigned.filter(b=>active(b)&&source(b)==='checking')
 const sent=open.filter(b=>b.stage==='sent'&&(!b.sentState||b.sentState==='check'))
 const unknown=open.filter(b=>outstanding(b)===null)
 const known=open.filter(b=>!sent.includes(b)).reduce((v,b)=>v+(outstanding(b)??0),0)
 const verify=sent.reduce((v,b)=>v+(outstanding(b)??0),0)
 return {assigned,early,open,sent,unknown,known,verify,bills}
}
export function bankCents(n:unknown){
 if(n==null||String(n).trim()==='')return null
 const out=Math.round(Number(n)*100)
 return Number.isSafeInteger(out)?out:null
}
function sumAccounts(rows:Account[],attr:'current_balance'|'available_balance'){
 const amounts=rows.map(a=>bankCents(a[attr]))
 return !amounts.length||amounts.some(n=>n==null)?null:amounts.reduce<number>((v,n)=>v+n!,0)
}
export function balances(accounts:Account[]){
 const checking=accounts.filter(a=>a.type==='checking'),savings=accounts.filter(a=>a.type==='savings')
 return {available:sumAccounts(checking,'available_balance'),current:sumAccounts(checking,'current_balance'),
   savings:sumAccounts(savings,'available_balance'),checking,savingAccounts:savings}
}
export function delayedBalance(accounts:Account[],now:number){
 return accounts.filter(a=>a.type==='checking').some(a=>{
   const at=Date.parse(a.updated_at)
   return !Number.isFinite(at)||at>now+60000||now-at>150*60000
 })
}
export function payHistory(pay:Deposit[],w:Period,now:string){
 const entries=pay.filter(e=>e.date>=w.start&&e.date<w.next&&e.date<=now)
 const prior=pay.filter(e=>e.date<w.next&&e.date<=now).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6)
 const sorted=prior.map(e=>e.value).sort((a,b)=>a-b),n=sorted.length
 const dates=[...new Set(entries.map(x=>x.date))].sort()
 const extra=dates.length>1&&dates.some(d=>d>=add(w.next,-6))
 return {entries,extra,latest:dates[dates.length-1],reference:n<3?null:Math.round((sorted[Math.floor(n/2)]+sorted[Math.floor((n-1)/2)])/2),n}
}
// Round cumulative days instead of each slice. Every month sums to the exact
// monthly target even across a leap year or a three-payday month.
function dailyRate(rate:number,day:string){
 const n=+day.slice(-2),m=dt(day)
 const size=new Date(Date.UTC(m.getUTCFullYear(),m.getUTCMonth()+1,0)).getUTCDate()
 return Math.round(rate*n/size)-Math.round(rate*(n-1)/size)
}
export function prorate(rate:Dollars,w:Period):Dollars{
 if(rate==null)return null
 let sum=0
 for(let d=w.start;d<w.next;d=add(d,1))sum+=dailyRate(rate,d)
 return sum
}
export const mixedStore=(i:Item)=>i.state!=='ignore'&&i.cat===7&&!i.resolved&&i.amount>0&&
 (/\b(wal[- ]?mart|target|costco|sam.s club|supercenter|supercentre)\b/i.test(i.name)||i.multi)
export const splitOf=(c:Policy,i:Item)=>{
 const split=c.splits?.[i.id]
 return split&&i.amount===split.total&&i.cat===7&&split.groceries>=0&&split.groceries<=Math.abs(i.amount)?split.groceries:null
}
export function parts(c:Policy,i:Item){
 if(i.state==='ignore'||(i.state==='pending'&&i.amount<0))return []
 const groceries=(splitOf(c,i)??0)*Math.sign(i.amount)
 return [{cat:i.cat,value:i.amount-groceries},{cat:0,value:groceries}].filter(x=>x.value!==0)
}
export const rowsFor=(p:Plan,w:Period)=>p.items.filter(i=>i.date>=w.start&&i.date<w.next).sort((a,b)=>b.date.localeCompare(a.date))
export function periodSpend(p:Plan,c:Policy,w:Period){
 const rows=rowsFor(p,w),posted=Array<number>(10).fill(0),pending=posted.slice()
 const mixed=rows.filter(i=>i.state!=='ignore'&&i.amount>0&&i.cat===7&&
   (mixedStore(i)||!!c.splits?.[i.id])&&splitOf(c,i)==null)
 const review=rows.filter(i=>i.review&&i.state==='ignore'&&i.amount>0)
 // An unpaid card purchase still needs cash on the next payday until the
 // household clears its hold or includes it in a bill.
 const carried=p.items.filter(i=>i.date<w.start&&!i.id.startsWith('bank:')&&i.state!=='ignore'&&i.fromChecking&&i.amount>0)
 let manual=carried.reduce((n,i)=>n+i.amount,0)
 for(const i of rows){
  for(const {cat,value} of parts(c,i))(i.state==='posted'?posted:pending)[cat]+=value
  if(!i.id.startsWith('bank:')&&i.state!=='ignore'&&i.fromChecking&&i.amount>0)manual+=i.amount
 }
 return {rows,posted,pending,review,mixed,manual,carried,spent:posted.map((n,j)=>n+pending[j])}
}
export function mealCost(orders:string,unit:Dollars):Dollars{
 if(unit==null||!/^\d{1,3}$/.test(orders))return null
 const cost=unit*Number(orders)
 return cost<=999999999?cost:null
}
export function allocation(c:Policy,w:Period){
 const set=c.cycles[w.key]
 return (set?.monthly??c.monthly).map((rate,i)=>set?.amounts[i]??prorate(rate,w))
}
// Preserve proration for unchanged amounts if the next deposit moves.
// Blank fields explicitly disable the default for this check.
export function ratesForSave(c:Policy,w:Period,values:Dollars[],monthly:boolean){
 if(monthly)return {amounts:emptyRates(),monthly:values}
 const rates=c.cycles[w.key]?.monthly??c.monthly
 return {amounts:values.map((value,i)=>value===prorate(rates[i],w)?null:value),
  monthly:rates.map((r,i)=>values[i]==null?null:r)}
}
// A plan keeps its own monthly rates. Only confirmed checks can originate
// carry. Positive carry expires at month end. An overage survives a reset.
export function fundLedger(p:Plan,c:Policy,key:string,until:string){
 const previous=Object.keys(c.cycles).filter(k=>k<key&&c.cycles[k].approved).sort()
 const carry=Array<number>(6).fill(0),expired=carry.slice()
 let lastMonth=''
 for(const k of [...previous,key]){
  const w=period(c,k),cfg=c.cycles[k],base=allocation(c,w)
  const byDay=new Map<string,number[]>()
  for(const i of rowsFor(p,w)){
    if(i.date>until)continue
    const v=byDay.get(i.date)??Array<number>(6).fill(0)
    for(const part of parts(c,i))if(part.cat<6)v[part.cat]+=part.value
    byDay.set(i.date,v)
  }
  if(lastMonth!==w.start.slice(0,7))carry.forEach((v,i)=>carry[i]=Math.min(0,v))
  const incoming=carry.slice(),monthStart=carry.slice()
  const cost=Array<number>(6).fill(0),added=cost.slice()
  for(let offset=0;offset<w.length;offset++){
    const d=add(w.start,offset),month=d.slice(0,7)
    if(offset>0&&lastMonth!==month&&d<=until){
      carry.forEach((v,i)=>{
        if(k===key)expired[i]+=Math.max(0,v)
        carry[i]=monthStart[i]=Math.min(0,v)
        cost[i]=added[i]=0
      })
    }
    for(let i=0;i<6;i++){
      const cap=base[i],override=cfg?.amounts[i],rate=(cfg?.monthly??c.monthly)[i]
      if(cap==null){carry[i]=Math.min(0,carry[i]);continue}
      added[i]+=override!=null?Math.round(cap*(offset+1)/w.length)-Math.round(cap*offset/w.length):dailyRate(rate!,d)
      cost[i]+=(byDay.get(d)?.[i]??0)
      carry[i]=monthStart[i]+added[i]-Math.max(0,cost[i])
    }
    lastMonth=month
  }
  if(k===key)return base.map((v,i)=>({amount:v,incoming:incoming[i],expired:expired[i],left:v==null?null:carry[i]}))
 }
 return []
}
export function overview(p:Plan,accounts:Account[],deposits:Deposit[],now:string,key:string,reliable:boolean){
 const c=policy(p,now),w=period(c,key),current=keyFor(c,now)===key,cycle=c.cycles[key]
 const bank=balances(accounts),pay=payHistory(deposits,w,now),due=scheduled(p,c,key,now)
 const following=scheduled(p,c,add(key,14),now)
 const ledger=periodSpend(p,c,w),funds=fundLedger(p,c,key,now)
 const funded=(i:number)=>Math.max(0,funds[i].left??0)
 const essentialSpent=[0,1,2].reduce((v,i)=>v+Math.max(0,ledger.spent[i]),0)
 const necessities=Math.max(funded(0)+funded(1)+funded(2),(cycle?.essentials??0)-essentialSpent)
 const envelopes=necessities+funded(3)+funded(4)+funded(5)
 const reserved=due.known+(cycle?.forward??0)+(cycle?.other??0)+(cycle?.saving??0)+(cycle?.cushion??0)+ledger.manual
 const overBudget=due.unknown.length&&cycle?.other==null
 const checkPayroll=pay.extra&&cycle?.checkedPayroll!==pay.latest
 const reason=!current?'Preview only':!reliable?'Refresh checking':bank.available==null?'Available balance missing':
   checkPayroll?'Review pay dates':due.early.length?'Check draft date':due.sent.length?'Check sent payments':overBudget?'Check unpriced bills':
   !cycle?.approved?'Review this paycheck':!pay.entries.length&&!cycle.confirmedPay?'Check the deposit':''
 // The available figure already reflects bank activity. Count the UNspent
 // parts of funds and unpaid commitments only. Never add income to it.
 const room=reason||bank.available==null?null:bank.available-reserved-envelopes
 const ready=room!==null&&room>=0
 return {c,w,cycle,bank,pay,checkPayroll,due,following,ledger,funds,necessities,envelopes,reserved,reason,room,ready,current}
}
export type Overview=ReturnType<typeof overview>
