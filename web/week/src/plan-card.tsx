import React,{useState} from 'react'
import {ChevronRight,ShoppingCart,Car,Baby,Utensils,UserRound,ArrowRight,Calculator,CalendarDays,ListChecks,ShoppingBag} from 'lucide-react'
import {cents,short,asInput,add} from './model'
import {bankCents,mealCost,actual,forBill,outstanding,type Overview,type Dollars} from './payday'
type Money=(v:Dollars)=>string
const icons=[ShoppingCart,Car,Baby,Utensils,UserRound,UserRound]
const order=[0,3,1,2,4,5]
export function CashCard({v,masked,info,edit,check,calendar,bills}:{v:Overview,masked:Money,info:()=>void,edit:()=>void,check:()=>void,calendar:()=>void,bills:()=>void}){
 const {bank,w,room,due,pay,current}=v
 const label=bank.checking.length===1?bank.checking[0].institution_name||'Linked bank':'Linked accounts'
 return <section className="hero payhero">
  {room!=null&&<><button className="bankline" onClick={info}><span>{room<0?'Funding gap':'Free after bills & funds'}</span><ChevronRight size={17}/></button>
    <div className={'big '+(room<0?'shortfall':'freeamount')}>{masked(Math.abs(room))}</div></>}
  <button className="cashline bankcash" onClick={info}><span>{room==null?label+' · ':''}Available checking</span><b>{bank.available==null?'Unavailable':masked(bank.available)}<ChevronRight size={15}/></b></button>
  <div className="balances"><span>Current {masked(bank.current)}</span><span>Savings {masked(bank.savings)}</span></div>
  <button className="cashline" onClick={calendar}><span><CalendarDays size={16}/>Next payday · est.</span><b>{short(w.next)}<ChevronRight size={15}/></b></button>
  <button className="cashline" onClick={bills}><span><ListChecks size={16}/>Bills to reserve{due.open.some(b=>b.estimate)?' ≈':''}</span><b>{masked(due.known)}<ChevronRight size={15}/></b></button>
  {(due.sent.length>0||due.unknown.length>0)&&<div className="cashsub">Separate · {[due.sent.length?masked(due.verify)+' sent':'',
    due.unknown.length?due.unknown.length+' to price':''].filter(Boolean).join(' · ')}</div>}
   {due.early.length>0&&<button className="early" onClick={edit}>{due.early[0].name} · verify possible early draft <ChevronRight size={15}/></button>}
  {room==null&&<button className="cashline resultline" onClick={current?edit:info}><span>Free after bills & funds</span><b>{v.reason}</b></button>}
  <button className="testbuy" onClick={current&&v.ready?check:edit}>{current&&v.ready?<><Calculator size={17}/>Check a purchase</>:!current?'Plan this check':v.cycle?.approved?'Review funds':'Review paycheck'}<ArrowRight size={17}/></button>
  <div className="cashsub last">{!current?'Balances above are today’s snapshot.':pay.entries.length?'Pay deposited '+masked(pay.entries.reduce((a,x)=>a+x.value,0))+' · included in checking':'Expected pay stays out until deposited'}</div>
 </section>
}
export function Funds({v,names,masked,edit,category,sort}:{v:Overview,names:string[],masked:Money,edit:()=>void,category:(n:number)=>void,sort:()=>void}){
 const {ledger,funds,ready,w,cycle}=v
 return <section className="panel funds">
   <div className="line heading"><h2>Funds through {short(w.end)}</h2><button className="text" onClick={edit}>{cycle?.approved?'Edit funds':'Set funds'}</button></div>
   <p className="desc">{ready?'Remaining includes pending purchases.':v.room!=null&&v.room<0?'Adjust the plan to cover the gap before spending.':!v.current?'Preview only. Balances are for today.':'Review this check to see what’s left.'}</p>
   {order.map(i=>{
     const f=funds[i],used=ledger.spent[i],Icon=icons[i],n=f.amount
     if(i>=4&&n===null&&!used)return null
     const cap=n==null?null:n+f.incoming-f.expired
     const over=f.left!=null&&f.left<0,unsorted=i===0&&ledger.mixed.length>0
     const left=ready&&!unsorted&&f.left!=null
     return <button key={i} className="row fund" onClick={()=>n==null&&!used?edit():category(i)}>
       <span className={'mark c'+i}><Icon size={19}/></span>
       <span className="grow"><span className="line"><b>{names[i]}</b><b className={left&&over?'orange':left?'green':'draft'}>{left?masked(Math.abs(f.left!))+(over?' over':' left'):ready&&unsorted?'Check split':cap==null?i===3&&v.c.diningHistory!=null?masked(v.c.diningHistory)+' typical':'Set amount':masked(Math.max(0,cap))+(ready?' plan':' draft')}</b></span>
         {cap!=null&&<span className="meter"><i style={{width:Math.min(100,Math.max(0,100*used/Math.max(1,cap)))+'%',background:over?'#bd632b':''}}/></span>}
         <small>{masked(used)} {used<0?'net credit':'tracked'}{left&&cap!=null?' of '+masked(Math.max(0,cap)):''}{ledger.pending[i]>0?' · '+masked(ledger.pending[i])+' pending':''}</small>
         {!!f.incoming&&<small>Carry {masked(f.incoming)}</small>}
       </span>
     </button>
   })}
   {cycle?.essentials!=null&&<p className="desc">Groceries, gas & kids share a {masked(cycle.essentials)} minimum for this check. {ready?'Remaining reserve '+masked(v.necessities)+'.':'These funds count toward it.'}</p>}
   {ledger.mixed.length>0&&<button className="sortbox" onClick={sort}><ShoppingBag size={18}/><span>Split {ledger.mixed.length} mixed-store {ledger.mixed.length===1?'purchase':'purchases'}<small>Which part was groceries?</small></span><ChevronRight size={15}/></button>}
 </section>
}
export function CashMath({v,masked}:{v:Overview,masked:Money}){
 const {bank,due,cycle,ledger,room,w}=v
 const line=(name:string,val:Dollars)=><div className="line" key={name}><span>{name}</span><b>{masked(val)}</b></div>
 return <div className="detail">
  <div className="arithmetic">{line('Available checking',bank.available)}
   {line('Known bills to reserve',due.known)}
   {due.sent.length>0&&line('Sent · check bank first',due.verify)}
   {line('Other unpaid costs',cycle?.other??null)}
   {!!cycle?.forward&&line('Kept for next payday',cycle.forward)}
   {line('Savings set aside',cycle?.saving??null)}
   {line('Checking cushion',cycle?.cushion??null)}
   {ledger.manual>0&&line('Card spending to repay',ledger.manual)}
   {line('Unspent funds · '+(cycle?.approved?'planned':'draft'),v.envelopes)}
   {room==null?<p>{v.reason}. No available spending figure yet.</p>:line(room<0?'Funding gap':'Free after funds',Math.abs(room))}
  </div>
  <p>Start with the available balance. Subtract outstanding bills, set-asides and unspent funds. Free after bills and funds is extra cash outside your categories. Count bank purchases once. Payroll already deposited is included. Savings stays separate.</p>
  <p>Sent payments are separate until you say whether they are reflected. A missing amount needs a check. A suggested bank match never marks a bill paid.</p>
  <div><h2>Linked accounts</h2>{[...bank.checking,...bank.savingAccounts].map(a=><div className="line accountrow" key={a.id}><span className="grow">{a.nickname||a.type}<small>{a.type} · available</small></span><b>{masked(bankCents(a.available_balance))}</b></div>)}</div>
  <p>Bank snapshots can lag. The bank does not supply an exact balance timestamp here. The import time shows the app’s last check. Confirm any newer transactions before relying on the plan.</p>
  <p>Check dates run from {short(w.start)} through {short(w.end)}. No button moves money.</p>
 </div>
}
export function PurchaseCheck({v,names,masked,hidden}:{v:Overview,names:string[],masked:Money,hidden:boolean}){
 const [value,set]=useState(''),[which,select]=useState(0)
 const mixed=which===0&&v.ledger.mixed.length>0
 const left=which===6?v.room:v.funds[which]?.left
 let amount:number|null=null
 try{amount=cents(value)}catch{}
 const after=left==null||amount==null?null:left-amount
 return <div className="detail">
  <label>Pay from<select value={which} onChange={e=>select(+e.target.value)}>{order.map(i=><option key={i} value={i}>{names[i]}</option>)}<option value="6">Outside all funds</option></select></label>
  <label>Full price including tax<span className="money"><span>$</span><input autoFocus inputMode="decimal" value={value} onChange={e=>set(e.target.value)} placeholder="0.00"/></span></label>
  <div aria-live="polite" className={after!=null&&after<0?'warning':'billnote'}>{hidden?'Show amounts to see results.':!v.ready?'Review this paycheck first.':mixed?'Sort mixed purchases first.':left==null?'Set an amount for this fund.':after==null?(value?'Enter a price like 12.50.':masked(left)+' in this fund.'):<b>{masked(Math.abs(after))} {after>=0?'would remain':'over this amount'} through {short(v.w.end)}</b>}</div>
  <p>Preview only. This leaves your funds unchanged. Allow for any purchases the bank hasn’t shown yet.</p>
 </div>
}
export function Schedule({v,masked}:{v:Overview,masked:Money}){
 const {w,pay,c}=v
 return <>
   <div className="billnote"><b>{pay.entries.length?'Posted this period':'No matching payroll deposit yet'}</b>{pay.entries.map((d,i)=><p key={i}>{short(d.date)} · {masked(d.value)} in checking</p>)}</div>
   <label>This deposit date<input type="date" required name="start" defaultValue={w.start} min={add(w.key,-6)} max={add(w.key,6)}/></label>
   <label>Next payday<input type="date" name="next" required defaultValue={w.next} min={add(w.key,8)} max={add(w.key,20)}/></label>
   <p className="desc">Biweekly schedule. Confirm holiday changes here. Later paydays stay on the regular cycle.</p>
   <div className="arithmetic">{[1,2,3].map(i=><div key={i} className="line"><span>Expected</span><b>{short(actual(c,add(w.key,i*14)))}</b></div>)}</div>
   {pay.reference!=null&&<p>{masked(pay.reference)} typical checking deposit based on the median of {pay.n} payroll entries. This is a reference only. Future pay is excluded.</p>}
 </>
}
function Money({name,title,init,placeholder='—'}:{name:string,title:string,init:Dollars,placeholder?:string}){
 return <label>{title}<span className="money"><span>$</span><input name={name} inputMode="decimal" defaultValue={asInput(init)} placeholder={placeholder}/></span></label>
}
export function EditFunds({v,names,masked}:{v:Overview,names:string[],masked:Money}){
 const {cycle,c,w,due}=v
 const rates=cycle?.monthly??c.monthly
 const [amt,change]=useState(()=>v.funds.map(f=>asInput(f.amount)))
 const [sourceRates,setRates]=useState(()=>rates.map(asInput))
 const [monthly,monthlyMode]=useState(false)
 const [orders,setOrders]=useState(''),[unit,setUnit]=useState(()=>asInput(c.orderCost??null))
 let estimate:Dollars=null
 try{estimate=mealCost(orders,cents(unit))}catch{}
 const applyEstimate=()=>{
   if(estimate==null)return
   const val=asInput(estimate)
   if(monthly)setRates(sourceRates.map((x,i)=>i===3?val:x))
   else change(amt.map((x,i)=>i===3?val:x))
 }
 const [sent,select]=useState<Record<string,string>>({})
 const [counted,setCounted]=useState(false)
 const payments=due.open.filter(b=>b.stage==='sent'&&b.sentState!=='included')
 const [draftDate,setDraftDate]=useState<Record<string,string>>({})
 const earlyHold=due.early.reduce((n,b)=>n+(draftDate[b.id]==='here'?(outstanding(b)??0):0),0)
 const remaining=due.early.filter(b=>!draftDate[b.id]).length+
   payments.filter(b=>!['included','reserve'].includes(sent[b.id]??b.sentState??'')).length
 const protectedSent=payments.reduce((n,b)=>{
   const before=b.sentState==='reserve',after=(sent[b.id]??b.sentState)==='reserve'
   return n+(Number(after)-Number(before))*(outstanding(b)??0)
 },0)
 const input=(n:string,i:number)=> <label key={i} className="limit"><span className="grow">{names[i]}<small>{monthly?'Per month':masked(v.ledger.spent[i])+' tracked'}{!monthly&&!!v.funds[i].incoming?' · '+masked(v.funds[i].incoming)+' carry':''}</small></span><span className="money"><span>$</span>
  <input name={n+i} aria-label={names[i]+(monthly?' per month':' for this check')} inputMode="decimal" value={monthly?sourceRates[i]:amt[i]} onChange={e=>{const val=e.target.value
    if(monthly)setRates(sourceRates.map((x,j)=>i===j?val:x))
    else change(amt.map((x,j)=>i===j?val:x))
  }} placeholder="—"/></span></label>
 return <>
  <div className="billnote"><b>{w.label} · {w.length} days</b>
   <p>{masked(due.known+protectedSent+earlyHold)} in known reserves {remaining>0?'plus payments to verify.':'for this check.'}</p>
  </div>
   {v.checkPayroll&&<p className="warning">Another payroll entry landed near payday. If this is an early check, close this form and update Pay dates first. Confirm only if it belongs to this period.</p>}
  {due.early.map(b=><div key={b.id} className="block">
    <h3>{b.name} · {masked(b.amount)}</h3>
    <p className="desc">{b.note}</p>
    <label>When will this leave checking?
     <select name={'early-'+b.id} value={draftDate[b.id]||''} onChange={e=>setDraftDate({...draftDate,[b.id]:e.target.value})}>
      <option value="">Still checking</option>
      <option value="here">Before payday · reserve this check</option>
      <option value="later">After deposit · keep {short(actual(c,forBill(c,b)))} plan</option>
      <option value="included">Already in available balance</option>
     </select>
    </label>
   </div>)}
  {payments.length>0&&<div className="block"><h3>Already reflected in checking?</h3>
    <p className="desc">These are already sent. Confirm whether the bank has taken them out of available checking.</p>
    {payments.map(b=><label key={b.id}>{b.name} · {masked(b.amount)}
      <select name={'sent-'+b.id} value={sent[b.id]??(b.sentState==='reserve'?'reserve':'check')} onChange={e=>select({...sent,[b.id]:e.target.value})}>
       <option value="check">Still checking</option><option value="included">Yes, already reflected</option><option value="reserve">No, keep it reserved</option>
      </select></label>)}</div>}
  <details><summary>Bills assigned to this check ({due.open.length})</summary>
    {due.open.map(b=><div className="line compact" key={b.id}><span>{b.name}{b.estimate?' ≈':''}</span><b>{masked(outstanding(b))}</b></div>)}<p className="desc">Use Bills to change a date, source, partial payment or paycheck.</p>
  </details>
  <div className="block"><h3>Protect first</h3>
   {due.unknown.length>0&&<p className="desc">Include any unpriced items paid from checking. Review {due.unknown.map(b=>b.name).join(', ')}.</p>}
   <Money title="Unpriced bills & other missing debits" name="other" init={cycle?.other??null} placeholder="0 if none"/>
   <p className="desc">Include only amounts not already in the available balance or listed reserves. Enter 0 if none.</p>
   <div className="pair"><Money title="Cash cushion" name="cushion" init={cycle?.cushion??null}/><Money title="For savings" name="saving" init={cycle?.saving??null} placeholder="0 if none"/></div>
   <details open={!!cycle?.forward}><summary>Keep money for the next check</summary>
     <p className="desc">{short(w.next)} has {masked(v.following.known)} in known reserves{v.following.unknown.length?' plus unpriced bills':''}. Future deposits are excluded.</p>
     <Money title="Extra cash to carry into next payday" name="forward" init={cycle?.forward??null} placeholder="Optional"/>
     <p className="desc">Set this aside for bills on the next check only. It becomes available for those bills on payday.</p>
   </details>
   {cycle?.essentials!=null&&<><Money title="Minimum for groceries, gas & kids combined" name="essentials" init={cycle.essentials}/><p className="desc">This is a floor. The individual funds count toward it.</p></>}
   {cycle?.memo&&<p className="desc">{cycle.memo}</p>}
  </div>
  <div className="block"><h3>Plan the funds</h3>
   <p className="desc">{monthly?'Set monthly amounts. This check gets its share by calendar day.':'Full pay period amounts, including what you already spent. Blank means unassigned.'}</p>
   <div className="filters"><button type="button" className={!monthly?'sel':''} onClick={()=>monthlyMode(false)}>This check</button><button type="button" className={monthly?'sel':''} onClick={()=>monthlyMode(true)}>Monthly defaults</button></div>
   <input type="hidden" name="mode" value={monthly?'monthly':'period'}/>
   {order.slice(0,2).map(i=>input(monthly?'rate':'value',i))}
   {c.diningHistory!=null&&<p className="desc">Eating out & coffee · {masked(c.diningHistory)} typical per check in past imports. Choose your amount together.</p>}
   <details className="orders"><summary>Estimate eating out by number of orders</summary>
     <p className="desc">Include orders already bought {monthly?'this month':'this check'}. Adjust the price for tax, tips, coffee and smaller orders.</p>
     <div className="pair"><label>Orders<input value={orders} inputMode="numeric" maxLength={3} onChange={e=>setOrders(e.target.value)}/></label>
     <label>Price per order<span className="money"><span>$</span><input inputMode="decimal" value={unit} onChange={e=>setUnit(e.target.value)}/></span></label></div>
     <button className="secondary full" type="button" onClick={applyEstimate} disabled={estimate==null}>{estimate==null?'Enter a count and price':'Use '+masked(estimate)+(monthly?' per month':' this check')}</button>
   </details>
   {order.slice(2).map(i=>input(monthly?'rate':'value',i))}
   {c.foodNote&&<details><summary>Where the food estimates came from</summary><p>{c.foodNote}</p><p>{c.mealsNote}</p><a className="planlink" href="https://www.fna.usda.gov/sites/default/files/resource-files/CostofFoodOct2026Thrifty.pdf" target="_blank" rel="noreferrer">USDA food costs ↗</a></details>}
   <p className="desc">Save the selected tab only. Unused funds carry within the month. Overages follow the next check. An extra payday adds no extra monthly allowance.</p>
  </div>
  {v.current&&<><label className="tick"><input type="checkbox" name="approve" checked={counted} onChange={e=>setCounted(e.target.checked)}/>I verified available checking, the deposited paycheck, upcoming bills, autopays and anything missing through payday. The amounts above are our plan.</label>
   {counted&&remaining>0&&<p className="warning">Check draft dates and sent payments above before confirming.</p>}</>}
  <p className="desc">{counted?'If the plan exceeds checking, you’ll see the gap.':'Saving a draft pauses spendable amounts until you confirm.'}</p>
 </>
}
