"use client"
import React,{useState,useEffect,useRef} from 'react'
import { MonitorPlay, HeartPulse, ShoppingBag, CalendarDays, Wallet, CircleCheck, CircleHelp, Plus, Minus, Utensils, ShoppingCart, Car, Baby, Package, Landmark, ChevronLeft, ChevronRight, Check, Share2, Copy, X, ReceiptText, UserRound, PiggyBank, CreditCard, ListFilter, RefreshCw, AlertCircle, Info, Clock3, Pencil, Banknote, BadgeCheck, ListChecks, ShieldCheck, Eye, EyeOff, Sparkles, CircleDollarSign } from 'lucide-react'
import {type Bill,type Goal,type Item,type Plan, add,today,friday,span,short,cash,uid,asInput,cents,stats,expand,sortBills,active,recap,categories,statusText,sum} from './model'
import {getPlan,putPlan,changed,importFeed} from './link'
import {clock, type FeedStatus} from './freshness'
import {PlanCard,MathLines,PurchaseCheck} from './plan-card'
import {isBank} from './ledger'
type Sheet={kind:'plan'|'share'|'info'|'item'|'bill'|'goal'|'check'|'day'|'delete',item?:Item,bill?:Bill,goal?:Goal,day?:string}
const tabs=['Week','Bills','Progress','Activity']
const icons=[Wallet,CalendarDays,PiggyBank,ReceiptText]
const marks=[ShoppingCart,Car,Baby,Utensils,UserRound,UserRound,Package,ShoppingBag,HeartPulse,MonitorPlay]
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
 const [health,setHealth]=useState<FeedStatus>({last:null,warning:'Checking import status.',running:false})
 const [syncError,setSyncError]=useState(''),[importing,setImporting]=useState(false),[hasRows,setHasRows]=useState(false)
 const [weekly,setWeekly]=useState('')
 const reading=useRef(false),fullRead=useRef(0),queued=useRef(false)
 form.current=modal
 async function read(quiet=false,pull=false,probe=false){
   if(locking.current||form.current)return
   if(reading.current){if(pull)queued.current=true;return}
   reading.current=true
   if(!quiet)setBusy(true)
   if(pull)setImporting(true)
   try{
     if(probe&&Date.now()-fullRead.current<75000&&!(await changed()))return
     let failure='',result=''
     if(pull){
       try{result=await importFeed()}
       catch{failure='Could not confirm the import. Showing saved activity.'}
     }
     const d=await getPlan()
     if(locking.current||form.current||version.current>d.revision){fullRead.current=0;return}
     d.accept();fullRead.current=Date.now()
     const now=today();const before=activeWeek.current;activeWeek.current=friday(now);setWeek(v=>!v||v===before?friday(now):v);setDay(now)
     version.current=d.revision;setRev(d.revision);setSaved(d.saved);setPlan(d.plan);setHints(d.hints)
     setLinked(d.linked);setDev(!!d.dev);setOld(false);error('');setHealth(d.health);setHasRows(d.hasRows)
     if(pull||d.health.last!==health.last)setSyncError(failure)
     if(pull&&result&&!d.health.warning&&!d.health.running)notify(result)
   }catch(e){setOld(true);if(!quiet)error(e instanceof Error?e.message:'Please check your connection and retry.')}
   finally{
     reading.current=false;setBusy(false);setImporting(false)
     if(queued.current&&!form.current){queued.current=false;void latestRead.current(false,true)}
   }
 }
 const latestRead=useRef(read);latestRead.current=read
 useEffect(()=>{
   const refresh=()=>{if(!document.hidden)void latestRead.current(true)}
   const probe=()=>{if(!document.hidden)void latestRead.current(true,false,true)}
   void read();window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh)
   const t=setInterval(probe,15000)
   return()=>{clearInterval(t);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
 },[])
 useEffect(()=>{
   if(!modal&&plan&&(old||queued.current)){
     const pull=queued.current
     queued.current=false
     void latestRead.current(true,pull)
   }
 },[modal])
 useEffect(()=>{if(health.running&&!modal){const t=setTimeout(()=>void latestRead.current(true),6000);return()=>clearTimeout(t)}},[health,modal])
 useEffect(()=>{if(!note)return;const t=setTimeout(()=>notify(''),3000);return()=>clearTimeout(t)},[note])
 function open(v:Sheet|null){error('');show(v);if(v?.kind==='goal')setType(v.goal?.savings??false)}
 function nav(n:number,choose=-1){setView(n);setFilter('All');setCat(choose);open(null);window.scrollTo(0,0)}
 async function save(p:Plan,msg='Changes saved'){
   if(saving||locking.current)return
   locking.current=true;setSaving(true);error('')
   try{
     const data=await putPlan(p,rev)
     setPlan(data.plan);version.current=data.revision;setRev(data.revision);setSaved(data.saved);notify(msg);fullRead.current=0;show(null);return true
   }catch(e){setOld(true);error(e instanceof Error?e.message:'Check the connection before retrying.');return false}
   finally{locking.current=false;setSaving(false)}
 }
 if(!plan||!week||!day)return <main className="loading"><img src="./mark.svg" alt="" width={48}/><h1>Our week</h1>{err?<><p>{err}</p><button className="primary" onClick={()=>read()}>Retry</button><a className="planlink" href="../index.html">Family Budget</a></>:<p>Opening your plan…</p>}</main>
 const p=plan,names=categories(p),s=stats(p,week), all=expand(p.bills,day).sort(sortBills), openBills=all.filter(active), actions=openBills.filter(b=>b.priority), attention=actions.length?actions:openBills.filter(b=>b.when&&b.when<=add(day,7))
 const shown=all.filter(b=>filter==='All'||(filter==='Open'?active(b):filter==='Sent'?b.stage==='sent':!active(b)))
 const activeFilter=filter==='review'&&!s.review.length?'All':filter
 const entries=s.rows.filter(i=>(cat<0||cat===i.cat)&&(activeFilter==='All'||(activeFilter==='review'?i.review:activeFilter==='ignore'?i.state==='ignore'&&!i.review:activeFilter===i.state)))
 const excluded=s.rows.filter(i=>i.state==='ignore'&&!i.review)
 const coverGap=week<(p as Plan&{start:string}).start
 const issue=old?'Your view may be out of date.':syncError||health.warning||(health.running?'Import in progress.':!linked?'Check your bank connection.':!hasRows?'No checking entries returned.':coverGap?'This week starts before tracking began.':'')
 const trust=!issue&&!importing
 const seeReview=()=>{nav(3);setFilter('review')}
 const modalItem=modal?.item,fromBank=!!modalItem&&isBank(modalItem.id),b=modal?.bill,g=modal?.goal
 const current=friday(day)===week
 const existingRule=modalItem?.merchant?p.merchantRules?.[modalItem.merchant]:undefined
 const masked=(v:number|null)=>hide?'••••':cash(v)
 const limitsReady=!!p.checked[week]
 function limits(){setWeekly(asInput(p.weekly?.[week]??null));setAmounts(s.limits.map(asInput));open({kind:'plan'})}
 function move(n:number){setWeek(add(week,n*7));setFilter('All');setCat(-1)}
 const weekNav=<div className="dates"><button className="ic" aria-label="Earlier week" onClick={()=>move(-1)}><ChevronLeft size={19}/></button><button className="thisdate" title="Return to this week" onClick={()=>setWeek(friday(day))}>{span(week)}{week.slice(0,4)!==day.slice(0,4)?', '+week.slice(0,4):''}</button><button className="ic" aria-label="Later week" onClick={()=>move(1)}><ChevronRight size={19}/></button></div>
 const listEntry=(i:Item)=><button className="row" key={i.id} onClick={()=>open({kind:'item',item:i})}><Mark i={i.cat}/><span className="grow"><b>{i.name}</b><small>{short(i.date)} · {i.review?'Transfer to check':i.state==='ignore'?i.why||'Excluded':names[i.cat]} · {i.review?(i.bankPending?'Pending':'Posted'):i.state==='ignore'?(i.bankPending?'Pending · excluded':'Excluded'):i.state==='posted'?'Posted':'Pending'}</small></span><b className={i.amount<0&&i.state!=='ignore'?'green':''}>{i.amount<0?'+':''}{masked(Math.abs(i.amount))}</b></button>
 function billLine(o:Bill,focus=false){
   const done=!active(o),overdue=o.when&&o.when<day&&!done
   const Icon=done?CircleCheck:o.stage==='sent'?Clock3:o.priority||overdue?AlertCircle:CalendarDays
   return <button key={o.id} className="row billrow" onClick={()=>open({kind:'bill',bill:o})}><span className={'mark '+(done?'c0':o.stage==='sent'?'c1':o.priority||overdue?'c3':'c6')}><Icon size={19}/></span><span className="grow"><b>{o.name}</b><small>{focus&&o.note&&!hide?o.note.split('. ')[0].replace(/\.$/,''):o.by+' · '+(o.when?(o.estimate?'Around ':'')+short(o.when):'Date to check')}</small></span><span className="end"><b>{o.amount==null?'—':(o.estimate?'≈ ':'')+masked(o.amount)}</b><small className={'flag f'+o.stage}>{overdue&&!done&&o.stage!=='sent'?'Review':statusText[o.stage]}</small></span></button>
 }
 const group=(title:string,children:React.ReactNode,action?:React.ReactNode)=><section className="panel"><div className="line heading"><h2>{title}</h2>{action}</div>{children}</section>
 const jump=(t:string,fn:()=>void)=><button className="text" onClick={fn}>{t}</button>
 const empty=(t:string)=><p className="empty">{t}</p>
 const breakdown=group('Where it went',<>
    <p className="desc">Every included purchase counts once, even in Other. Tap a category for the exact charges.</p>
    {names.map((_,i)=>{
      const cap=s.caps[i]??null,v=s.spend[i]+s.hold[i],count=s.rows.filter(x=>x.cat===i&&x.state!=='ignore').length
      if(cap===null&&!count)return null
      return <button className="row catrow" key={i} onClick={()=>nav(3,i)}><Mark i={i}/><span className="grow"><b>{names[i]}</b>
      {cap!==null?<><span className="meter"><i style={{width:Math.min(100,Math.max(0,100*v/Math.max(cap,1)))+'%',background:v>cap?'#ca622e':''}}/></span><small>Target {masked(cap)} incl. carry</small></>:<small>{count} {count===1?'entry':'entries'}{s.hold[i]>0?' · '+masked(s.hold[i])+' pending':''}</small>}</span><b className={cap!==null&&v>cap?'orange':''}>{masked(v)}</b></button>})}
    {!s.rows.some(i=>i.state!=='ignore')&&empty('No purchases recorded for this week.')}
    {excluded.length>0&&<button className="text full" onClick={()=>{nav(3);setFilter('ignore')}}>Review excluded activity ({excluded.length})</button>}</>,jump('Activity',()=>nav(3)))
 const shareText=recap(p,week,trust)
 const capDate=week!==friday(day)&&week<day?week:day

 async function submit(e:React.FormEvent<HTMLFormElement>){
   e.preventDefault()
   const data=new FormData(e.currentTarget), get=(k:string)=>String(data.get(k)||'').trim()
   try{
    if(modal?.kind==='item'){
      if(modalItem&&fromBank){
        const excluded=data.has('excluded'),cat=+get('cat')
        const item:Item={...modalItem,cat,state:excluded?'ignore':modalItem.bankPending?'pending':'posted',review:false,pinned:true}
        const merchantRules={...p.merchantRules},key=modalItem.merchant
        if(key&&data.has('forget'))delete merchantRules[key]
        else if(key&&data.has('remember')&&!excluded)merchantRules[key]={cat,from:day,after:new Date().toISOString()}
        if(await save({...p,merchantRules,items:p.items.map(x=>x.id===item.id?item:x)},excluded?'Kept out of spending':'Category saved')){
          if(modalItem.review&&s.review.length===1&&filter==='review')nav(0)
          else if(cat!==modalItem.cat||excluded!==(modalItem.state==='ignore')){setCat(-1);setFilter('All')}
        }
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
      const values=amounts.map(cents),total=cents(weekly)
      const checked=data.has('ready')
      if(checked&&total==null&&!values.some(x=>x!==null))throw Error('Add a limit first or save an unconfirmed draft.')
      if(checked&&week>friday(day))throw Error('Save a draft for now. Confirm once the week starts.')
      await save({...p,weekly:{...p.weekly,[week]:total},limits:{...p.limits,[week]:values},checked:{...p.checked,[week]:checked}},checked?'Weekly plan saved':'Draft saved')
    }
   }catch(e){error(e instanceof Error?e.message:'Check the fields.')}
 }
 async function remove(){
    if(!window.confirm('Remove this entry from the tracker? This only changes the plan.'))return
    if(modalItem)await save({...p,items:p.items.filter(i=>i.id!==modalItem.id)},'Entry removed')
    if(g)await save({...p,goals:p.goals.filter(i=>i.id!==g.id)},'Goal removed')
    if(b&&!b.monthly&&!b.id.includes('~'))await save({...p,bills:p.bills.filter(i=>i.id!==b.id)},'Bill removed')
 }
 const label=modal?.kind==='check'?'Check a purchase':modal?.kind==='plan'?'Plan our week':modal?.kind==='item'?(modalItem?'Edit activity':'Add spending'):modal?.kind==='bill'?(b?'Check a bill':'Add a bill'):modal?.kind==='goal'?(g?'Update progress':'New goal or card'):modal?.kind==='info'?'About your numbers':modal?.kind==='day'?short(modal.day!):'Share the week'
 const primary=(title:string)=><button className="primary full" type="submit" disabled={saving}>{saving?'Saving…':title}</button>
 const footer=(verb:string,canRemove:boolean)=><>{err&&<p className="warning" role="alert">{err}</p>}{primary(verb)}{canRemove&&<button type="button" disabled={saving} className="remove" onClick={remove}>Remove from tracker</button>}</>
 const goalCard=(v:Goal)=>{
   const progress=v.baseline==null||!v.baseline||v.amount===null?null:Math.min(100,Math.max(0,100*(v.savings?v.amount:v.baseline-v.amount)/v.baseline))
   return <button className="goal" key={v.id} onClick={()=>open({kind:'goal',goal:v})}><div className="line"><span className={'mark '+(v.savings?'c0':'c1')}>{v.savings?<PiggyBank size={21}/>:<CreditCard size={19}/>}</span><b className="grow">{v.name}</b><Pencil size={16}/></div>
    <div className="number">{masked(v.amount)}{v.savings&&<small> of {masked(v.baseline)}</small>}</div>
    {progress!==null&&<span className="meter"><i style={{width:progress+'%'}}/></span>}
    <small>{v.asof?editDate(v.asof):'Update amount'}{v.rate!==null?' · '+v.rate+'% APR':''}{progress!==null&&!hide?' · '+Math.round(progress)+'% '+(v.savings?'saved':'paid down'):''}</small><p className="desc">{hide?"":v.note}</p></button>
 }
 const reloadButton=<button className="text sync" aria-label="Sync now" disabled={busy||health.running} onClick={()=>read(false,true)}><RefreshCw size={15} className={busy||health.running?'spin':''}/>{busy||health.running?'Checking…':'Sync now'}</button>
 return <><div className="shell"><header>
   <div className="line"><button onClick={()=>nav(0)} className="brand"><img width={37} height={37} alt="" src="./mark.svg"/>Our week</button>
    <div className="actions"><button className="ic" onClick={()=>setHide(!hide)} aria-label={hide?'Show amounts':'Hide amounts'}>{hide?<EyeOff size={19}/>:<Eye size={19}/>}</button><button className="share" onClick={()=>open({kind:'share'})}><Share2 size={17}/>Share</button></div></div>
   <nav aria-label="Main">{tabs.map((v,i)=>{const Icon=icons[i];return <button key={v} aria-current={i===view?'page':undefined} onClick={()=>nav(i)}><Icon size={20}/>{v}</button>})}</nav>
 </header>
 <main>
 {dev&&<p className="warning">Preview · sample data</p>}

 <div className="line title"><h1>{view===0?(current?'This week':'Week view'):view===3?'Activity':tabs[view]}</h1>{view===0||view===3?weekNav:<button className="primary" onClick={()=>open({kind:view===1?'bill':'goal'})}><Plus size={17}/>{view===1?'Bill':'Goal or card'}</button>}</div>
 <div className="context"><button className="text subtle" onClick={()=>open({kind:'info'})}><Info size={15}/>{health.last?'Feed checked '+clock(health.last):'Import details'}</button>{reloadButton}</div>
 {(view===0||view===3)&&!current&&jump('Return to this week',()=>setWeek(friday(day)))}
 {issue&&<p className="warning notice" role="status">{issue} Check your bank for anything missing. {old&&<button className="text" onClick={()=>read()}>Reload</button>}</p>}
 {view===0&&<div className="columns">
   <div className="stack">
    <PlanCard s={s} masked={masked} trust={trust} info={()=>open({kind:'info'})} edit={limits} check={()=>open({kind:'check'})} examine={()=>nav(3)} review={seeReview}/>
    {s.review.length>0&&<button className="nudge review" onClick={seeReview}><CircleHelp size={21}/><span><b>Check {s.review.length} {s.review.length===1?'transfer':'transfers'}</b><small>{masked(s.reserved)} set aside in the plan</small></span><ChevronRight size={17}/></button>}
    <div className="quick"><button className="secondary" onClick={()=>open({kind:'item'})}><Plus size={18}/>Add expense</button>
    {s.ceiling!=null?<button className="secondary" onClick={limits}><ListChecks size={18}/>Edit plan</button>:<button className="secondary" onClick={()=>nav(3)}><ReceiptText size={18}/>Activity</button>}</div>
    {group('Check together',attention.length?<>{attention.slice(0,3).map(o=>billLine(o,true))}</>:empty('Review your full bill list each payday.'),jump('View bills',()=>nav(1)))}
   </div><div className="stack">{breakdown}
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
   <div className="filters">{['All','posted','pending','ignore',...(s.review.length?['review']:[])].map(f=><button className={activeFilter===f?'sel':''} onClick={()=>setFilter(f)} key={f}>{f==='ignore'?'Excluded':f==='review'?'Check':f[0].toUpperCase()+f.slice(1)}</button>)}</div>
   {activeFilter==='review'&&<p className="desc">Tap a transfer. Keep it excluded if you moved money or paid a separate bill. Uncheck the box to count a purchase.</p>}
   <div className="panel">{entries.length?entries.map(listEntry):empty('No entries here for this week.')}</div>
   <p className="desc">Tap an entry to see its source or correct a category. Pending amounts and dates can change. Bank entries update on import.</p>
 </>}
 <footer><ShieldCheck size={15}/> <a className="planlink" href="../index.html">Family Budget</a> · {saved?'Saved '+new Date(saved).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/Chicago'}):'Ready to use'}</footer>
 </main></div>
 {note&&!modal&&<div className="toast" role="status"><CircleCheck size={18}/>{note}</div>}

 {modal&&<Modal title={label} close={()=>open(null)} saving={saving}>
 {modal.kind==='check'&&<PurchaseCheck s={s} masked={masked} hidden={hide}/>}
 {modal.kind==='info'&&<div className="detail">
 <MathLines s={s} trust={trust} masked={masked}/>
 <p>{health.last?'Last successful feed check '+clock(health.last)+'.':'Import time unavailable.'} {hasRows?'Newest checking entry dated '+editDate(p.snapshot)+'.':''} Sync now asks the connected service for changes. Your bank may show newer activity.</p>
 <p>Friday to Thursday, Central time. Linked checking plus manual purchases. Card payments, bills and deposits are separate. Tap an excluded entry in Activity to correct it.</p>
 <p>Credits can only offset purchases. Unclear outgoing transfers reduce the plan until you confirm them. Category targets are guides within the shared limit.</p>
 <p>Only add cash or purchases from unlinked accounts. Verify your available cash, bills and balances separately. No button moves money.</p>
 <a className="secondary full" href="../index.html">Open Family Budget</a></div>}
 {modal.kind==='share'&&<div className="detail"><p>Review the text before sharing. It leaves out your bank balances, card details and individual purchases. Share summary sends text. For access on both phones, manage household invites.</p><a className="secondary full" href="../index.html?weekly=invite">Manage household invites</a><pre>{shareText}</pre>
 <button className="primary full" onClick={async()=>{try{if(navigator.share){await navigator.share({text:shareText});open(null)}else{await navigator.clipboard.writeText(shareText);notify('Summary copied');open(null)}}catch(e){if((e as Error).name!=='AbortError')error('Select the text above to copy it manually.')}}}><Share2 size={17}/>Share summary</button>
 <button className="text full" onClick={async()=>{try{await navigator.clipboard.writeText(shareText);notify('Summary copied');open(null)}catch{error('Select the text above to copy it manually.')}}}><Copy size={16}/>Copy text</button>{err&&<p>{err}</p>}</div>}
 {modal.kind==='day'&&<div>{s.rows.filter(x=>x.date===modal.day).map(listEntry)}{!s.rows.some(x=>x.date===modal.day)&&empty('Nothing recorded for this day.')}<button className="primary full" onClick={()=>open({kind:'item',day:modal.day})}>Add expense</button></div>}
 {modal.kind==='item'&&fromBank&&modalItem&&<form onSubmit={submit}>
 <div className="billnote"><b>{modalItem.name} · {masked(Math.abs(modalItem.amount))}{modalItem.amount<0?' credit':''}</b><p>{editDate(modalItem.date)} · {modalItem.note}</p></div>
 <label>Where does this belong?<select name="cat" defaultValue={modalItem.cat}>{names.map((n,i)=><option key={i} value={i}>{n}</option>)}</select></label>
 <label className="tick"><input type="checkbox" name="excluded" defaultChecked={modalItem.state==='ignore'}/>{modalItem.review?'Keep excluded and release this hold':'Exclude from weekly totals'}</label>
 {modalItem.merchant&&<label className="tick"><input type="checkbox" name="remember"/>Use this category for new imports from {modalItem.name} on both phones</label>}
 {existingRule&&<label className="tick"><input type="checkbox" name="forget"/>Stop using the saved {names[existingRule.cat]} rule for this merchant</label>}
 {modalItem.bankPending&&<p className="desc">Your bank may replace this pending entry. Check your correction after it posts.</p>}
 {footer(modalItem.review?'Confirm transfer choice':'Save category',false)}</form>}
 {modal.kind==='item'&&!fromBank&&<form onSubmit={submit}><p className="desc">Only add cash or unlinked purchases here. Checking activity loads automatically.</p>
 <div className="pair"><Inputs required name="amount" label="Amount" amount={modalItem?.amount??null}/><label>Type<select name="kind" defaultValue={(modalItem?.amount??0)<0?'refund':'paid'}><option value="paid">Purchase</option><option value="refund">Refund</option></select></label></div>
 <label>Where or what<input name="name" placeholder="Store or short description" maxLength={70} defaultValue={modalItem?.name} required/></label>
 <label>Category<select name="cat" defaultValue={modalItem?.cat??(cat>=0?cat:6)}>{names.map((n,i)=><option key={i} value={i}>{n}</option>)}</select></label>
 <div className="pair"><label>Date<input type="date" name="date" defaultValue={modalItem?.date||modal.day||capDate} max={day} required/></label>
 <label>Status<select name="state" defaultValue={modalItem?.state||'posted'}><option value="posted">Posted</option><option value="pending">Pending</option><option value="ignore">Excluded</option></select></label></div>
 <label>Note<input name="note" maxLength={200} defaultValue={modalItem?.note}/></label>
 {footer('Save activity',!!modalItem)}</form>}
 {modal.kind==='plan'&&<form onSubmit={submit}><p className="desc">{span(week)} · Agree on one limit for both of you, after bills and savings. Include spending already recorded this week.</p>
 <label>Shared weekly limit<span className="money"><span>$</span><input aria-label="Shared weekly limit" inputMode="decimal" placeholder="Enter an amount" value={weekly} onChange={e=>setWeekly(e.target.value)}/></span></label>
 <p className="desc">Each week starts fresh. All included purchases count, regardless of category.</p>
 {p.limits[add(week,-7)]&&<button type="button" className="text" onClick={()=>{setWeekly(asInput(p.weekly?.[add(week,-7)]??null));setAmounts(p.limits[add(week,-7)].map(asInput))}}>Copy last week</button>}
 <details open={s.limits.some(v=>v!==null)}><summary>Optional category targets</summary>
 <div className="limits">{names.slice(0,6).map((n,i)=><label className="limit" key={i}><Mark i={i}/><span className="grow">{n}{s.carry[i]!==0&&<small>{cash(s.carry[i])} carried</small>}</span><span className="money"><span>$</span><input aria-label={n} inputMode="decimal" value={amounts[i]} onChange={e=>setAmounts(amounts.map((v,j)=>i===j?e.target.value:v))} placeholder="—"/></span></label>)}</div>
 <p className="desc">Unused category amounts carry within the month. Overspending carries forward. Neither changes your shared limit.</p></details>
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
