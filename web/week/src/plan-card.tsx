import React,{useState} from 'react'
import {ArrowRight,Calculator,ChevronRight} from 'lucide-react'
import {cash,cents,stats} from './model'
type Totals=ReturnType<typeof stats>
type Money=(v:number|null)=>string
export function PlanCard({s,masked,trust,info,edit,check,examine,review}:{
 s:Totals,masked:Money,trust:boolean,info:()=>void,edit:()=>void,check:()=>void,examine:()=>void,review:()=>void
}){
 const planned=s.left!=null,show=trust&&planned
 const used=Math.max(0,s.used)
 const label=show?(s.left!<0?'Over the weekly limit':'Left in our weekly plan'):planned?'Plan needs a refresh':'This week so far'
 return <section className={'hero decision'+(show&&s.left!<0?' overplan':'')}>
  <div className="line"><span className="heroLabel">{label}</span><button className="math" onClick={info}>See the math <ChevronRight size={15}/></button></div>
  <div className="big">{show?masked(Math.abs(s.left!)):masked(used)}</div>
  {show?<><div className="planbar"><i style={{width:Math.min(100,used/Math.max(1,s.ceiling!)*100)+'%'}}/></div>
    <div className="usage">{masked(used)} used of {masked(s.ceiling)}{s.reserved>0?' including holds':''}</div></>:
    <div className="usage">{planned?'Recorded so far. Remaining amount hidden.':'Pick one spending limit to share.'}</div>}
  <div className="parts">
    <button onClick={examine}><span>Posted, net</span><b>{masked(s.posted)}</b></button>
    <button onClick={examine}><span>Pending</span><b>{masked(s.pending)}</b></button>
    {s.reserved>0&&<button onClick={review}><span>To verify</span><b>{masked(s.reserved)}</b></button>}
  </div>
  <button className="testbuy" onClick={show?check:planned?info:edit}>{show?<><Calculator size={17}/>Check a purchase</>:planned?'Check import status':'Plan week'}<ArrowRight size={16}/></button>
 </section>
}

export function PurchaseCheck({s,masked,hidden}:{s:Totals,masked:Money,hidden:boolean}){
 const [value,set]=useState('')
 let amount:number|null=null
 try{amount=cents(value)}catch{}
 const after=s.left!=null&&amount!=null?s.left-amount:null
 return <div className="detail">
   <p>Enter the full price, including tax. This preview changes nothing in your plan.</p>
   <label>Purchase price<span className="money"><span>$</span><input autoFocus inputMode="decimal" value={value} onChange={e=>set(e.target.value)} placeholder="0.00"/></span></label>
   <div aria-live="polite" className={after!=null&&after<0?'warning':'billnote'}>
     {hidden?'Show amounts first to see the result.':after==null?(value?'Enter an amount like 12.50.':masked(s.left)+' in the weekly plan before this purchase.'):
        <><b>{cash(Math.abs(after))} {after>=0?'would remain':'over the shared limit'}</b><p>After this purchase, with the activity recorded so far.</p></>}
   </div>
   <p className="desc">This checks your agreed limit only. Check your bank for available money and allow for missing purchases.</p>
 </div>
}
export function MathLines({s,masked,trust}:{s:Totals,masked:Money,trust:boolean}){
  const credits=-s.rows.filter(x=>x.state==='posted'&&x.amount<0).reduce((v,x)=>v+x.amount,0)
  const line=(k:string,n:number)=><div className="line" key={k}><span>{k}</span><b>{masked(n)}</b></div>
  return <div className="arithmetic">
    {s.ceiling!=null&&line('Shared limit',s.ceiling)}
    {line('Posted purchases',s.posted+credits)}
    {credits>0&&line('Posted merchant credits',-credits)}
    {line('Pending purchases',s.pending)}
    {s.reserved>0&&line('Transfers to verify',s.reserved)}
    {line('Used for the plan',Math.max(0,s.used))}
    {s.left!=null&&trust&&line(s.left<0?'Over the limit':'Left in the plan',Math.abs(s.left))}
    {s.creditWaiting>0&&<p>{masked(s.creditWaiting)} in pending credits is left out until posted.</p>}
  </div>
}
