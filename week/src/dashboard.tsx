"use client"
import React,{useState,useEffect,useRef} from 'react'
import { CalendarDays, Wallet, CircleCheck, CircleHelp, Plus, Minus, Utensils, ShoppingCart, Car, Baby, Package, Landmark, ChevronLeft, ChevronRight, Check, Share2, Copy, X, ReceiptText, UserRound, PiggyBank, CreditCard, ListFilter, RefreshCw, AlertCircle, Info, Clock3, Pencil, Banknote, BadgeCheck, ListChecks, ShieldCheck, Eye, EyeOff, Sparkles, CircleDollarSign } from 'lucide-react'
import {type Bill,type Goal,type Item,type Plan, add,today,friday,span,short,cash,uid,asInput,cents,stats,expand,sortBills,active,recap,categories,statusText,sum} from './model'
import {getPlan,putPlan} from './link'
import {isBank} from './ledger'
type Sheet={kind:'plan'|'share'|'info'|'item'|'bill'|'goal'|'day'|'delete',item?:Item,bill?:Bill,goal?:Goal,day?:string}
const tabs=['Week','Bills','Progress','Activity']
const icons=[Wallet,CalendarDays,PiggyBank,ReceiptText]
const marks=[ShoppingCart,Car,Baby,Utensils,UserRound,UserRound,Package]
function Mark({i}:{i:number}){const Icon=marks[i];return <span className={'mark c'+i}><Icon size={19}/></span>}
const editDate=(d:string)=>d?short(d)+', '+d.slice(0,4):'Date to check'
const defaultAmounts=()=>Array<string>(6).fill('')
const monthName=(d:string)=>new Date(d+'-01T12:00:00Z').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})
function Inputs({label,name,amount,required=false}:{label:string,name:string,amount:number|null,required?:boolean}){return <label>{label}<span className="money"><span>$</span><input name={name} type="text" inputMode="decimal" placeholder="—" required={required} defaultValue={asInput(amount)}/></span></label>}
function Modal({children,close,title,saving}:{children:React.ReactNode,close:()=>void,title:string,saving:boolean}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const d=ref.current!;d.showModal();document.body.style.overflow='hidden';return()=>{d.close();document.body.style.overflow=''}},[])
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();if(!saving)close()}} aria-label={title} onClick={e=>{if(e.target===ref.current&&!saving)close()}}><div className="inner"><div className="line"><h2>{title}</h2><button className="ic" aria-label="Close" disabled={saving} onClick={close}><X size={22}/></button></div>{children}</div></dialog>
}
export default function Dashboard(){
 const [hints,setHints]=useState<Record<string,string>>({}), [linked,setLinked]=useState(false)
 const [plan,setPlan]=useState<Plan|null>(null), [day,setDay]=useState(''),[week,setWeek]=useState(''),[rev,setRev]=useState(-1),[saved,setSaved]=useState<string|null>(null)
 const [err,error]=useState(''),[note,notify]=useState(''),[saving,setSaving]=useState(false),[modal,show]=useState<Sheet|null>(null),[view,setView]=useState(0),[dev,setDev]=useState(false),[filter,setFilter]=useState('All'),[cat,setCat]=useState(-1),[busy,setBusy]=useState(false),[old,setOld]=useState(false),[hide,setHide]=useState(false)
 const [amounts,setAmounts]=useState(defaultAmounts),[progressType,setType]=useState(false)
 const activeWeek=useRef(""),version=useRef(-1),locking=useRef(false),form=useRef<Sheet|null>(null)
 form.current=modal
 async function read(quiet=false){
   if(locking.current||form.current)return
   if(!quiet)setBusy(true)
   try{
     const d=await getPlan()
     if(locking.current||form.current||version.current>d.revision)return
     const now=today();const before=activeWeek.current;activeWeek.current=friday(now);setWeek(v=>!v||v===before?friday(now):v);setDay(now)
     version.current=d.revision;setRev(d.revision);setSaved(d.saved);setPlan(d.plan);setHints(d.hints);setLinked(d.linked);setDev(!!d.dev);setOld(false);error('')
   }catch(e){setOld(true);if(!quiet)error(e instanceof Error?e.message:'Please check your connection and retry.')}
   finally{setBusy(false)}
 }
 useEffect(()=>{void read();const focus=()=>{if(!document.hidden)void read(true)};window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);const t=setInterval(focus,90000);return()=>{clearInterval(t);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus)}},[])
 useEffect(()=>{if(!note)return;const t=setTimeout(()=>notify(''),3000);return()=>clearTimeout(t)},[note])
 function open(v:Sheet|null){error('');show(v);if(v?.kind==='goal')setType(v.goal?.savings??false)}
 function nav(n:number,choose=-1){setView(n);setFilter('All');setCat(choose);open(null);window.scrollTo(0,0)}
 async function save(p:Plan,msg='Changes saved'){
   if(saving||locking.current)return
   locking.current=true;setSaving(true);error('')
   try{
     const data=await putPlan(p,rev)
     setPlan(p);version.current=data.revision;setRev(data.revision);setSaved(data.saved);notify(msg);setOld(false);show(null);return true
   }catch(e){setOld(true);error(e instanceof Error?e.message:'Check the connection before retrying.');return false}
   finally{locking.current=false;setSaving(false)}
 }
 if(!plan||!week||!day)return <main className="loading"><img src="./mark.svg" alt="" width={48}/><h1>Our week</h1>{err?<><p>{err}</p><button className="primary" onClick={()=>read()}>Retry</button><a className="planlink" href="../web/index.html">Family Budget</a></>:<p>Opening your plan…</p>}</main>
 const p=plan,names=categories(p),s=stats(p,week), all=expand(p.bills,day).sort(sortBills), openBills=all.filter(active), actions=openBills.filter(b=>b.priority), attention=actions.length?actions:openBills.filter(b=>b.when&&b.when<=add(day,7))
 const shown=all.filter(b=>filter==='All'||(filter==='Open'?active(b):filter==='Sent'?b.stage==='sent':!active(b)))
 const entries=s.rows.filter(i=>(cat<0||cat===i.cat)&&(filter==='All'||filter===i.state))
 const modalItem=modal?.item,fromBank=!!modalItem&&isBank(modalItem.id),b=modal?.bill,g=modal?.goal
 const current=friday(day)===week
 const dayNames=['Fri','Sat','Sun','Mon','Tue','Wed','Thu']
 const chart=dayNames.map((label,i)=>{const d=add(week,i),rows=s.rows.filter(x=>x.date===d);return {d,label,done:sum(rows.filter(x=>x.state==='posted'&&x.amount>0)),pending:sum(rows.filter(x=>x.state==='pending'&&x.amount>0))}})
 const max=Math.max(...chart.map(x=>x.done+x.pending),1)
 const skip=sum(s.rows.filter(i=>i.state==='ignore')),refunds=sum(s.rows.filter(i=>i.state==='posted'&&i.amount<0))
 const masked=(v:number|null)=>hide?'••••':cash(v)
 const limitsReady=!!p.checked[week]
 function limits(){setAmounts(s.limits.map(asInput));open({kind:'plan'})}
 function move(n:number){setWeek(add(week,n*7));setFilter('All');setCat(-1)}
 const weekNav=<div className="dates"><button className="ic" aria-label="Earlier week" onClick={()=>move(-1)}><ChevronLeft size={19}/></button><button className="thisdate" title="Return to this week" onClick={()=>setWeek(friday(day))}>{span(week)}{week.slice(0,4)!==day.slice(0,4)?', '+week.slice(0,4):''}</button><button className="ic" aria-label="Later week" onClick={()=>move(1)}><ChevronRight size={19}/></button></div>
 const listEntry=(i:Item)=><button className="row" key={i.id} onClick={()=>open({kind:'item',item:i})}><Mark i={i.cat}/><span className="grow"><b>{i.name}</b><small>{short(i.date)} · {names[i.cat]} · {i.state==='ignore'?'Excluded':i.state==='posted'?'Posted':'Pending'}</small></span><b className={i.amount<0?'green':''}>{i.amount<0?'+':''}{masked(Math.abs(i.amount))}</b></button>
 function billLine(o:Bill,focus=false){
   const done=!active(o),overdue=o.when&&o.when<day&&!done
   const Icon=done?CircleCheck:o.stage==='sent'?Clock3:o.priority||overdue?AlertCircle:CalendarDays
   return <button key={o.id} className="row billrow" onClick={()=>open({kind:'bill',bill:o})}><span className={'mark '+(done?'c0':o.stage==='sent'?'c1':o.priority||overdue?'c3':'c6')}><Icon size={19}/></span><span className="grow"><b>{o.name}</b><small>{focus&&o.note&&!hide?o.note.split('. ')[0].replace(/\.$/,''):o.by+' · '+(o.when?(o.estimate?'Around ':'')+short(o.when):'Date to check')}</small></span><span className="end"><b>{o.amount==null?'—':(o.estimate?'≈ ':'')+masked(o.amount)}</b><small className={'flag f'+o.stage}>{overdue&&!done&&o.stage!=='sent'?'Review':statusText[o.stage]}</small></span></button>
 }
 const group=(title:string,children:React.ReactNode,action?:React.ReactNode)=><section className="panel"><div className="line heading"><h2>{title}</h2>{action}</div>{children}</section>
 const jump=(t:string,fn:()=>void)=><button className="text" onClick={fn}>{t}</button>
 const empty=(t:string)=><p className="empty">{t}</p>
 function summary(){
   return <div className="hero"><div className="herohead"><div><div className="heroLabel">Posted this week</div><div className="big">{masked(s.posted)}</div></div><div className="hold"><div className="heroLabel">Pending</div><strong>{masked(s.pending)}</strong></div></div>
    <div className="graph">{chart.map(x=><button key={x.d} onClick={()=>open({kind:'day',day:x.d})} aria-label={x.label+' '+short(x.d)+' purchases'} className={x.d===day?'today':''}><span className="tower"><span className="segment stripe" style={{height:x.pending/max*100+'%'}}/><span className="segment" style={{height:x.done/max*100+'%'}}/></span><span>{x.label}</span></button>)}</div>
    <div className="key"><span><i/>Purchases</span><span><i className="stripe"/>Pending</span>{refunds<0&&<span>{masked(-refunds)} refunded</span>}</div>
    <button className="explainer" onClick={()=>open({kind:'info'})}>How totals work <Info size={14}/></button></div>
 }
 const breakdown=group('Weekly spending',<>
    <p className="desc">{limitsReady?'Limits include carryover. Pending purchases count once.':'Track purchases now. Set limits together once bills are covered.'}</p>
    {[6,0,1,2,3,4,5].map(i=>{
      const cap=s.caps[i]??null,v=s.spend[i]+s.hold[i],count=s.rows.filter(x=>x.cat===i&&x.state!=='ignore').length
      if(i===6&&!count)return null
      return <button className="row catrow" key={i} onClick={()=>nav(3,i)}><Mark i={i}/><span className="grow"><b>{i===6?'To sort · '+count:names[i]}</b>
      {cap!==null?<><span className="meter"><i style={{width:Math.min(100,Math.max(0,100*v/Math.max(cap,1)))+'%',background:v>cap?'#ca622e':''}}/></span><small>{masked(v)} tracked · {masked(cap)} limit</small></>:i===6?<small>Tap to categorize</small>:s.hold[i]!==0?<small>Includes {masked(s.hold[i])} pending</small>:null}</span><b className={cap!==null&&v>cap?'orange':''}>{cap===null?(count?masked(v):'—'):masked(Math.abs(cap-v))+(v>cap?' over':' left')}</b></button>})}
    {skip!==0&&<button className="text full" onClick={()=>{nav(3);setFilter('ignore')}}>Review {masked(skip)} excluded from spending</button>}</>,jump('Set limits',limits))
 const shareText=recap(p,week)
 const capDate=week!==friday(day)&&week<day?week:day

 async function submit(e:React.FormEvent<HTMLFormElement>){
   e.preventDefault()
   const data=new FormData(e.currentTarget), get=(k:string)=>String(data.get(k)||'').trim()
   try{
    if(modal?.kind==='item'){
      if(modalItem&&fromBank){
        const item:Item={...modalItem,cat:+get('cat'),state:data.has('excluded')?'ignore':modalItem.note.includes('Pending')?'pending':'posted'}
        await save({...p,items:p.items.map(x=>x.id===item.id?item:x)},'Category saved')
        return
      }
      const val=cents(get('amount'))
      if(!val||!get('name'))throw Error('Enter a name and an amount above zero.')
      const item:Item={id:modalItem?.id||uid(),date:get('date'),amount:val*(get('kind')==='refund'?-1:1),cat:+get('cat'),state:get('state') as Item['state'],name:get('name'),note:get('note')}
      const dup=p.items.find(x=>x.id!==item.id&&x.amount===item.amount&&x.name.toLowerCase()===item.name.toLowerCase()&&x.state!=='ignore'&&(x.date===item.date||x.state==='pending'))
      if(dup&&item.state!=='ignore'&&!window.confirm('This looks like an existing entry. If a payment cleared, edit the pending row instead. Add a separate purchase anyway?'))return
      if(await save({...p,items:[item,...p.items.filter(x=>x.id!==item.id)]},'Activity saved')){
        setWeek(friday(item.date));setCat(-1);setFilter('All')
      }
    }else if(modal?.kind==='bill'){
      if(!get('name'))throw Error('Give the bill a name.')
      const when=get('when')||null,cycle=when?.slice(0,7)||b?.cycle||day.slice(0,7)
      const bill:Bill={id:b?.id||uid(),name:get('name'),by:get('by'),amount:cents(get('amount')),note:get('note'),stage:get('stage') as Bill['stage'],priority:data.has('priority'),estimate:data.has('estimate'),monthly:data.has('monthly'),when,cycle}
      const existing=p.bills.filter(x=>x.id!==bill.id)
      if(existing.some(x=>x.id.split('~')[0]===bill.id.split('~')[0]&&x.cycle===bill.cycle))throw Error('This bill already has a row for that month. Edit that row instead.')
      await save({...p,bills:[...existing,bill]},'Bill tracker updated')
    }else if(modal?.kind==='goal'){
      const amount=cents(get('amount')),baseline=cents(get('baseline'))??(!progressType?amount:null)
      if(!get('name')||(progressType&&(!baseline||baseline<=0)))throw Error('Enter a name and a positive savings target.')
      const goal:Goal={id:g?.id||uid(),name:get('name'),savings:progressType,amount,baseline,asof:amount===null?null:(g?.amount===amount?g.asof:day),rate:get('rate')?Number(get('rate')):null,note:get('note')}
      await save({...p,goals:[...p.goals.filter(x=>x.id!==goal.id),goal]},'Progress saved')
    }else if(modal?.kind==='plan'){
      const values=amounts.map(cents)
      const checked=data.has('ready')
      if(checked&&!values.some(x=>x!==null))throw Error('Add a limit first or save an unconfirmed draft.')
      if(checked&&week>friday(day))throw Error('Save a draft for now. Confirm once the week starts.')
      await save({...p,limits:{...p.limits,[week]:values},checked:{...p.checked,[week]:checked}},checked?'Weekly plan saved':'Draft saved')
    }
   }catch(e){error(e instanceof Error?e.message:'Check the fields.')}
 }
 async function remove(){
    if(!window.confirm('Remove this entry from the tracker? This only changes the plan.'))return
    if(modalItem)await save({...p,items:p.items.filter(i=>i.id!==modalItem.id)},'Entry removed')
    if(g)await save({...p,goals:p.goals.filter(i=>i.id!==g.id)},'Goal removed')
    if(b&&!b.monthly&&!b.id.includes('~'))await save({...p,bills:p.bills.filter(i=>i.id!==b.id)},'Bill removed')
 }
 const label=modal?.kind==='plan'?'Weekly limits':modal?.kind==='item'?(modalItem?'Edit activity':'Add spending'):modal?.kind==='bill'?(b?'Check a bill':'Add a bill'):modal?.kind==='goal'?(g?'Update progress':'New goal or card'):modal?.kind==='info'?'About your numbers':modal?.kind==='day'?short(modal.day!):'Share the week'
 const primary=(title:string)=><button className="primary full" type="submit" disabled={saving}>{saving?'Saving…':title}</button>
 const footer=(verb:string,canRemove:boolean)=><>{err&&<p className="warning" role="alert">{err}</p>}{primary(verb)}{canRemove&&<button type="button" disabled={saving} className="remove" onClick={remove}>Remove from tracker</button>}</>
 const goalCard=(v:Goal)=>{
   const progress=v.baseline==null||!v.baseline||v.amount===null?null:Math.min(100,Math.max(0,100*(v.savings?v.amount:v.baseline-v.amount)/v.baseline))
   return <button className="goal" key={v.id} onClick={()=>open({kind:'goal',goal:v})}><div className="line"><span className={'mark '+(v.savings?'c0':'c1')}>{v.savings?<PiggyBank size={21}/>:<CreditCard size={19}/>}</span><b className="grow">{v.name}</b><Pencil size={16}/></div>
    <div className="number">{masked(v.amount)}{v.savings&&<small> of {masked(v.baseline)}</small>}</div>
    {progress!==null&&<span className="meter"><i style={{width:progress+'%'}}/></span>}
    <small>{v.asof?editDate(v.asof):'Update amount'}{v.rate!==null?' · '+v.rate+'% APR':''}{progress!==null&&!hide?' · '+Math.round(progress)+'% '+(v.savings?'saved':'paid down'):''}</small><p className="desc">{hide?"":v.note}</p></button>
 }
 const reloadButton=<button className="ic" aria-label="Reload saved changes" disabled={busy} onClick={()=>read()}><RefreshCw size={18} className={busy?'spin':''}/></button>
 return <><div className="shell"><header>
   <div className="line"><button onClick={()=>nav(0)} className="brand"><img width={37} height={37} alt="" src="./mark.svg"/>Our week</button>
    <div className="actions"><button className="ic" onClick={()=>setHide(!hide)} aria-label={hide?'Show amounts':'Hide amounts'}>{hide?<EyeOff size={19}/>:<Eye size={19}/>}</button>{reloadButton}<button className="share" onClick={()=>open({kind:'share'})}><Share2 size={17}/>Share</button></div></div>
   <nav aria-label="Main">{tabs.map((v,i)=>{const Icon=icons[i];return <button key={v} aria-current={i===view?'page':undefined} onClick={()=>nav(i)}><Icon size={20}/>{v}</button>})}</nav>
 </header>
 <main>
 {dev&&<p className="warning">Preview · sample data</p>}
 {old&&<button className="warning full" onClick={()=>read()}>This view may be outdated. Tap to reload.</button>}
 <div className="line title"><h1>{view===0?(current?'This week':'Week view'):view===3?'Activity':tabs[view]}</h1>{view===0||view===3?weekNav:<button className="primary" onClick={()=>open({kind:view===1?'bill':'goal'})}><Plus size={17}/>{view===1?'Bill':'Goal or card'}</button>}</div>
 <div className="context"><button className="text subtle" onClick={()=>open({kind:'info'})}><Info size={15}/>{linked?'Checking activity through '+short(p.snapshot):'Check bank connection'}</button>{!current&&(view===0||view===3)&&jump('Today',()=>setWeek(friday(day)))}</div>
 {(view===0||view===3)&&(!linked||add(p.snapshot,3)<day||week<(p as Plan&{start:string}).start)&&<p className="warning">Checking data is incomplete for this period. Confirm before relying on totals.</p>}
 {view===0&&<div className="columns">
   <div className="stack">{summary()}
    <div className="quick"><button className="primary" onClick={()=>open({kind:'item'})}><Plus size={19}/>Add expense</button><button className="secondary" onClick={limits}><ListChecks size={19}/>{limitsReady?'Edit limits':'Plan week'}</button></div>
    {limitsReady&&breakdown}
    {group('Check together',attention.length?<>{attention.slice(0,4).map(o=>billLine(o,true))}</>:empty('Review your full bill list each payday.'),jump('View bills',()=>nav(1)))}
   </div><div className="stack">{!limitsReady&&breakdown}
   <button className="nudge" onClick={()=>nav(2)}><PiggyBank size={25}/><span><b>Savings & card balances</b><small>Check balances and update progress</small></span></button></div>
 </div>}
 {view===1&&<>
   <div className="filters">{['All','Open','Sent','Closed'].map(f=><button className={filter===f?'sel':''} onClick={()=>setFilter(f)} key={f}>{f}</button>)}</div>
   <p className="desc">Sent payments await confirmation. Check both sides before paying again. ≈ means an estimate.</p>
   <div className="columns bills">{[...new Set(shown.map(o=>o.cycle))].sort().map(m=>{const rows=shown.filter(o=>o.cycle===m);return <React.Fragment key={m}>{group(monthName(m),rows.map(x=>billLine(x)),<small>{rows.filter(active).length} open</small>)}</React.Fragment>})}</div>{!shown.length&&empty('No bills in this view.')}
 </>}
 {view===2&&<><p className="desc">Update from statements. Bill payments do not automatically change these balances.</p><div className="goalgrid">{[...p.goals].sort((a,b)=>Number(b.savings)-Number(a.savings)).map(goalCard)}</div>{!p.goals.length&&empty('Add your first savings goal or card.')}</>}
 {view===3&&<>
   <div className="line tools"><select aria-label="Category" value={cat} onChange={e=>setCat(+e.target.value)}><option value={-1}>All categories</option>{names.map((v,i)=><option key={i} value={i}>{v}</option>)}</select><button className="primary" onClick={()=>open({kind:'item'})}><Plus size={17}/>Add</button></div>
   <div className="filters">{['All','posted','pending','ignore'].map(f=><button className={filter===f?'sel':''} onClick={()=>setFilter(f)} key={f}>{f==='ignore'?'Excluded':f[0].toUpperCase()+f.slice(1)}</button>)}</div>
   <div className="panel">{entries.length?entries.map(listEntry):empty('No entries here for this week.')}</div>
   <p className="desc">Tap an entry to sort it. Bank entries update with the feed. Mark manual payments as posted when they clear.</p>
 </>}
 <footer><ShieldCheck size={15}/> <a className="planlink" href="../web/index.html">Family Budget</a> · {saved?'Saved '+new Date(saved).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/Chicago'}):'Ready to use'}</footer>
 </main></div>
 {note&&!modal&&<div className="toast" role="status"><CircleCheck size={18}/>{note}</div>}

 {modal&&<Modal title={label} close={()=>open(null)} saving={saving}>
 {modal.kind==='info'&&<div className="detail"><p>{linked?'Latest checking activity dated '+editDate(p.snapshot)+'.':'No checking entries returned.'} Reload checks the existing bank feed and your shared updates. New bank activity can take time to appear.</p>
 <p>Posted spending is purchases minus refunds. Pending charges are separate until you mark them posted. The bars show purchases by day. Excluded transfers, deposits and bill payments stay out.</p>
 <p>Weeks run Friday through Thursday, Central time. Totals describe what’s been entered. An empty week doesn’t mean the bank had no activity.</p>
 <p>Only enter cash or unlinked spending. To sort a bank purchase, tap it in Activity. Deposits, transfers and fixed bills are filtered. Bill status and debt balances need your confirmation. No button moves money.</p>
 <a className="secondary full" href="../web/index.html">Open Family Budget</a></div>}
 {modal.kind==='share'&&<div className="detail"><p>Review the text before sharing. It leaves out your bank balances, card details and individual purchases. Share summary sends text. For access on both phones, manage household invites.</p><a className="secondary full" href="../web/index.html?weekly=invite">Manage household invites</a><pre>{shareText}</pre>
 <button className="primary full" onClick={async()=>{try{if(navigator.share){await navigator.share({text:shareText});open(null)}else{await navigator.clipboard.writeText(shareText);notify('Summary copied');open(null)}}catch(e){if((e as Error).name!=='AbortError')error('Select the text above to copy it manually.')}}}><Share2 size={17}/>Share summary</button>
 <button className="text full" onClick={async()=>{try{await navigator.clipboard.writeText(shareText);notify('Summary copied');open(null)}catch{error('Select the text above to copy it manually.')}}}><Copy size={16}/>Copy text</button>{err&&<p>{err}</p>}</div>}
 {modal.kind==='day'&&<div>{s.rows.filter(x=>x.date===modal.day).map(listEntry)}{!s.rows.some(x=>x.date===modal.day)&&empty('Nothing recorded for this day.')}<button className="primary full" onClick={()=>open({kind:'item',day:modal.day})}>Add expense</button></div>}
 {modal.kind==='item'&&fromBank&&modalItem&&<form onSubmit={submit}>
 <div className="billnote"><b>{modalItem.name} · {masked(modalItem.amount)}</b><p>{modalItem.note}</p></div>
 <label>Where does this belong?<select name="cat" defaultValue={modalItem.cat}>{names.map((n,i)=><option key={i} value={i}>{n}</option>)}</select></label>
 <label className="tick"><input type="checkbox" name="excluded" defaultChecked={modalItem.state==='ignore'}/>Exclude from weekly totals</label>
 {footer('Save category',false)}</form>}
 {modal.kind==='item'&&!fromBank&&<form onSubmit={submit}><p className="desc">Only add cash or unlinked purchases here. Checking activity loads automatically.</p>
 <div className="pair"><Inputs required name="amount" label="Amount" amount={modalItem?.amount??null}/><label>Type<select name="kind" defaultValue={(modalItem?.amount??0)<0?'refund':'paid'}><option value="paid">Purchase</option><option value="refund">Refund</option></select></label></div>
 <label>Where or what<input name="name" placeholder="Store or short description" maxLength={70} defaultValue={modalItem?.name} required/></label>
 <label>Category<select name="cat" defaultValue={modalItem?.cat??(cat>=0?cat:6)}>{names.map((n,i)=><option key={i} value={i}>{n}</option>)}</select></label>
 <div className="pair"><label>Date<input type="date" name="date" defaultValue={modalItem?.date||modal.day||capDate} max={day} required/></label>
 <label>Status<select name="state" defaultValue={modalItem?.state||'posted'}><option value="posted">Posted</option><option value="pending">Pending</option><option value="ignore">Excluded</option></select></label></div>
 <label>Note<input name="note" maxLength={200} defaultValue={modalItem?.note}/></label>
 {footer('Save activity',!!modalItem)}</form>}
 {modal.kind==='plan'&&<form onSubmit={submit}><p className="desc">{span(week)} · Start with the categories you want to limit. Blank means undecided.</p>
 {p.limits[add(week,-7)]&&<button type="button" className="text" onClick={()=>setAmounts(p.limits[add(week,-7)].map(asInput))}>Copy last week</button>}
 <div className="limits">{names.slice(0,6).map((n,i)=><label className="limit" key={i}><Mark i={i}/><span className="grow">{n}{s.carry[i]!==0&&<small>{cash(s.carry[i])} carried</small>}</span><span className="money"><span>$</span><input aria-label={n} inputMode="decimal" value={amounts[i]} onChange={e=>setAmounts(amounts.map((v,j)=>i===j?e.target.value:v))} placeholder="—"/></span></label>)}</div>
 <p className="desc">Unused money carries within the month. Overspending carries forward. Unsorted purchases stay separate until categorized.</p>
 <label className="tick"><input type="checkbox" name="ready" defaultChecked={limitsReady}/>We checked available cash and all commitments through payday. These limits are funded.</label>
 <p className="desc">Leave unchecked to save a draft without remaining amounts.</p>{footer('Save week',false)}</form>}
 {modal.kind==='bill'&&<form onSubmit={submit}>
 {b&&<div className="billnote"><b>{b.name} · {b.amount===null?'Amount to check':cash(b.amount)}</b><p>{b.note||'Check your latest bill and payment history.'}</p>{hints[b.id]&&<p className="pendingNotice"><b>{hints[b.id]}</b></p>}</div>}
 <label>Payment status<select name="stage" defaultValue={b?.stage||'check'}><option value="check">Needs a check</option><option value="planned">Planned</option><option value="sent">Paid · check posting</option><option value="done">Confirmed paid</option><option value="skip">Not due this cycle</option></select></label>
 <div className="pair"><Inputs name="amount" amount={b?.amount??null} label={b?.stage==='sent'?'Amount sent':'Amount'}/><label>Check by<input name="when" type="date" defaultValue={b?.when??''}/></label></div>
 <label>Who handles it<select name="by" defaultValue={b?.by??'Household'}>{['Household',...p.names].map(v=><option key={v}>{v}</option>)}</select></label>
 <details open={!b}><summary>{b?'Edit details & reminders':'Bill details'}</summary>
 <label>Name<input name="name" defaultValue={b?.name} maxLength={70} required/></label>
 <label>Notes<textarea name="note" rows={3} maxLength={600} defaultValue={b?.note}/></label>
 <label className="tick"><input type="checkbox" name="estimate" defaultChecked={b?.estimate}/>Estimated date or amount</label>
 <label className="tick"><input type="checkbox" name="priority" defaultChecked={b?.priority}/>Pin to this week while open</label>
 <label className="tick"><input type="checkbox" name="monthly" defaultChecked={b?.monthly}/>Repeat monthly as an estimate</label></details>
 <p className="desc">Saving updates this tracker only. It never sends a payment.</p>
 {footer('Save status',!!b&&!b.monthly&&!b.id.includes('~'))}</form>}
 {modal.kind==='goal'&&<form onSubmit={submit}>
 {!g&&<label>Type<select value={progressType?'save':'debt'} onChange={e=>setType(e.target.value==='save')}><option value="debt">Card or loan</option><option value="save">Savings</option></select></label>}
 <label>Name<input required name="name" maxLength={70} defaultValue={g?.name}/></label>
 <Inputs name="amount" label={progressType?'Saved now':'Current balance'} amount={g?.amount??null}/>
 <Inputs name="baseline" required={progressType} label={progressType?'Goal amount':'Starting balance'} amount={g?.baseline??null}/>
 {!progressType&&<label>APR (%)<input name="rate" type="number" inputMode="decimal" step="0.01" min="0" max="100" defaultValue={g?.rate??''} placeholder="Unknown"/></label>}
 <label>Notes<textarea rows={3} name="note" defaultValue={g?.note} maxLength={380}/></label>{footer('Save progress',!!g)}</form>}
 </Modal>}</>
}
