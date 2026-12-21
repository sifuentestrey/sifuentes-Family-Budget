"use client"
import React,{useState,useEffect,useRef} from 'react'
import { MonitorPlay, HeartPulse, ShoppingBag, CalendarDays, Wallet, CircleCheck, CircleHelp, Plus, Minus, Utensils, ShoppingCart, Car, Baby, Package, Landmark, ChevronLeft, ChevronRight, Check, Share2, Copy, X, ReceiptText, UserRound, PiggyBank, CreditCard, ListFilter, RefreshCw, AlertCircle, Info, Clock3, Pencil, Banknote, BadgeCheck, ListChecks, ShieldCheck, Eye, EyeOff, Sparkles, CircleDollarSign } from 'lucide-react'
import {type Bill,type Goal,type Item,type Plan, add,today,friday,span,short,cash,uid,asInput,cents,stats,expand,sortBills,active,recap,categories,statusText,sum} from './model'
import {getPlan,putPlan,changed,importFeed} from './link'
import {clock, type FeedStatus} from './freshness'
import {CashCard,Funds,CashMath,EditFunds,PurchaseCheck,Schedule} from './plan-card'
import {policy,keyFor,ratesForSave,actual,forBill,outstanding,source,overview,period,emptyRates,parts,splitOf,mixedStore,type Account,type Deposit,type Cycle,type Policy} from './payday'
import {isBank} from './ledger'
type Sheet={kind:'plan'|'share'|'info'|'item'|'bill'|'goal'|'schedule'|'check'|'day'|'delete',item?:Item,bill?:Bill,goal?:Goal,day?:string}
const tabs=['Home','Bills','Progress','Activity']
const icons=[Wallet,CalendarDays,PiggyBank,ReceiptText]
const marks=[ShoppingCart,Car,Baby,Utensils,UserRound,UserRound,Package,ShoppingBag,HeartPulse,MonitorPlay]
function Mark({i}:{i:number}){const Icon=marks[i];return <span className={'mark c'+i}><Icon size={19}/></span>}
const editDate=(d:string)=>d?short(d)+', '+d.slice(0,4):'Date to check'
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
 const [progressType,setType]=useState(false)
 const activeWeek=useRef(""),version=useRef(-1),locking=useRef(false),form=useRef<Sheet|null>(null)
 const [health,setHealth]=useState<FeedStatus>({last:null,warning:'Checking import status.',running:false})
 const [syncError,setSyncError]=useState(''),[importing,setImporting]=useState(false),[hasRows,setHasRows]=useState(false)
 const [accounts,setAccounts]=useState<Account[]>([]),[deposits,setDeposits]=useState<Deposit[]>([])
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
     const now=today();const before=activeWeek.current;activeWeek.current=keyFor(policy(d.plan,now),now);setWeek(v=>!v||v===before?activeWeek.current:v);setDay(now)
     setAccounts(d.accounts);setDeposits(d.deposits)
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
 function nav(n:number,choose=-1){setView(n);setFilter(n===1?'Paycheck':'All');setCat(choose);open(null);window.scrollTo(0,0)}
 async function save(p:Plan,msg='Changes saved'){
   if(saving||locking.current)return
   locking.current=true;setSaving(true);error('')
   try{
     const data=await putPlan(p,rev)
     setPlan(data.plan);version.current=data.revision;setRev(data.revision);setSaved(data.saved);notify(msg);fullRead.current=0;show(null);return true
   }catch(e){setOld(true);error(e instanceof Error?e.message:'Check the connection before retrying.');return false}
   finally{locking.current=false;setSaving(false)}
 }
 if(!plan||!week||!day)return <main className="loading"><img src="./mark.svg" alt="" width={48}/><h1>Family Budget</h1>{err?<><p>{err}</p><button className="primary" onClick={()=>read()}>Retry</button><a className="planlink" href="../index.html?tools=1">Family Budget</a></>:<p>Opening your plan…</p>}</main>
 const p=plan,names=categories(p),c=policy(p,day),w=period(c,week)
 const current=keyFor(c,day)===week,coverGap=!!p.start&&w.start<p.start
 const issue=old?'Your view may be out of date.':syncError||health.warning||(health.running?'Import in progress.':!linked?'Check your bank connection.':!hasRows?'No checking entries returned.':coverGap?'This period starts before tracking began.':'')
 const trust=!issue&&!importing
 const v=overview(p,accounts,deposits,day,week,trust),s=v.ledger,all=v.due.bills
 const shown=filter==='Paycheck'?v.due.assigned:filter==='Next'?all.filter(b=>forBill(c,b)===add(week,14)):all.filter(b=>filter==='All'||(filter==='Open'?active(b):filter==='Sent'?b.stage==='sent':!active(b)))
 const activeFilter=(filter==='review'&&!s.review.length)||(filter==='mixed'&&!s.mixed.length)?'All':filter
 const entries=s.rows.filter(i=>(cat<0||cat===i.cat||parts(c,i).some(x=>x.cat===cat))&&(activeFilter==='All'||(activeFilter==='mixed'?s.mixed.includes(i):activeFilter==='review'?i.review:activeFilter==='ignore'?i.state==='ignore'&&!i.review:activeFilter===i.state)))
 const seeReview=()=>{nav(3);setFilter('review')}
 const seeMixed=()=>{nav(3);setFilter('mixed')}
 const modalItem=modal?.item,fromBank=!!modalItem&&isBank(modalItem.id),b=modal?.bill,g=modal?.goal
 const existingRule=modalItem?.merchant?p.merchantRules?.[modalItem.merchant]:undefined
 const masked=(v:number|null)=>hide?'••••':cash(v)
 const limits=()=>open({kind:'plan'})
 function move(n:number){setWeek(add(week,n*14));setFilter(view===1?'Paycheck':'All');setCat(-1)}
 const weekNav=<div className="dates"><button className="ic" aria-label="Earlier paycheck" onClick={()=>move(-1)}><ChevronLeft size={19}/></button><button className="thisdate" title="Current paycheck" onClick={()=>setWeek(keyFor(c,day))}>{w.label}{w.start.slice(0,4)!==day.slice(0,4)?', '+w.start.slice(0,4):''}</button><button className="ic" aria-label="Later paycheck" onClick={()=>move(1)}><ChevronRight size={19}/></button></div>
 const listEntry=(i:Item)=><button className="row" key={i.id} onClick={()=>open({kind:'item',item:i})}><Mark i={i.cat}/><span className="grow"><b>{i.name}</b><small>{short(i.date)} · {i.review?'Transfer to check':i.state==='ignore'?i.why||'Excluded':splitOf(c,i)!=null?'Groceries '+masked(splitOf(c,i))+' · Shopping '+masked(Math.abs(i.amount)-splitOf(c,i)!):names[i.cat]} · {i.review?(i.bankPending?'Pending':'Posted'):i.state==='ignore'?(i.bankPending?'Pending · excluded':'Excluded'):i.state==='posted'?'Posted':'Pending'}</small></span><b className={i.amount<0&&i.state!=='ignore'?'green':''}>{i.amount<0?'+':''}{masked(Math.abs(i.amount))}</b></button>
 function billLine(o:Bill,focus=false){
   const done=!active(o),overdue=o.when&&o.when<day&&!done
   const Icon=done?CircleCheck:o.stage==='sent'?Clock3:o.priority||overdue?AlertCircle:CalendarDays
   return <button key={o.id} className="row billrow" onClick={()=>open({kind:'bill',bill:o})}><span className={'mark '+(done?'c0':o.stage==='sent'?'c1':o.priority||overdue?'c3':'c6')}><Icon size={19}/></span><span className="grow"><b>{o.name}</b><small>{focus&&o.note&&!hide?o.note.split('. ')[0].replace(/\.$/,''):o.by+' · '+(o.when?(o.estimate?'Around ':'')+short(o.when):'Date to check')}</small>{!focus&&<small>{source(o)==='note'?'Reminder':source(o)==='other'?'Other account':'From '+short(actual(c,forBill(c,o)))+' check'}{o.cleared?' · '+masked(o.cleared)+' reflected':''}</small>}</span><span className="end"><b>{o.amount==null?'—':(o.estimate?'≈ ':'')+masked(o.amount)}</b><small className={'flag f'+o.stage}>{overdue&&!done&&o.stage!=='sent'?'Review':o.stage==='sent'?(o.sentState==='included'?'In balance':o.sentState==='reserve'?'Sent · held':'Sent · verify'):statusText[o.stage]}</small></span></button>
 }
 const group=(title:string,children:React.ReactNode,action?:React.ReactNode)=><section className="panel"><div className="line heading"><h2>{title}</h2>{action}</div>{children}</section>
 const jump=(t:string,fn:()=>void)=><button className="text" onClick={fn}>{t}</button>
 const empty=(t:string)=><p className="empty">{t}</p>
 const shareText=['Our paycheck · '+w.label,'Next payday expected '+short(w.next),...([0,3,1,2,4,5].map(i=>{
    const f=v.funds[i]
    if(i===0&&s.mixed.length)return 'Groceries · check mixed purchases'
    if(!v.ready||f.left==null)return s.spent[i]?names[i]+' · '+cash(s.spent[i])+' tracked':''
    return names[i]+' · '+cash(Math.abs(f.left))+(f.left<0?' over':' left')
  })),...(!v.ready?['Review the plan before spending.']:[]),v.due.sent.length?v.due.sent.length+' payments to verify.':''].filter(Boolean).join('\n')
 const capDate=w.end<day?w.end:day
 const reset=(pc:Policy,keys:string[])=>{
   const cycles={...pc.cycles}
   for(const k of keys)if(cycles[k])cycles[k]={...cycles[k],approved:false}
   return {...pc,cycles}
 }
 const attention=[...v.due.assigned.filter(x=>active(x)&&x.priority),...v.due.assigned.filter(x=>active(x)&&!x.priority)].slice(0,3)
 const mixedItem=modalItem&&modalItem.cat===7&&modalItem.amount>0
 
 async function submit(e:React.FormEvent<HTMLFormElement>){
   e.preventDefault()
   const data=new FormData(e.currentTarget), get=(k:string)=>String(data.get(k)||'').trim()
   try{
    if(modal?.kind==='item'){
      if(modalItem&&fromBank){
        const excluded=data.has('excluded'),cat=+get('cat')
        const item:Item={...modalItem,cat,state:excluded?'ignore':modalItem.bankPending?'pending':'posted',review:false,pinned:true}
        const splits={...c.splits}, portion=cents(get('groceries'))
        if(!excluded&&portion!=null&&cat===7){
          if(portion>Math.abs(item.amount))throw Error('The grocery part cannot exceed this purchase.')
          splits[item.id]={groceries:portion,total:item.amount}
        }else delete splits[item.id]
        const merchantRules={...p.merchantRules},key=modalItem.merchant
        if(key&&data.has('forget'))delete merchantRules[key]
        else if(key&&data.has('remember')&&!excluded)merchantRules[key]={cat,from:day,after:new Date().toISOString()}
        if(await save({...p,payday:{...c,splits},merchantRules,items:p.items.map(x=>x.id===item.id?item:x)},excluded?'Kept out of spending':'Category saved')){
          if((modalItem.review&&s.review.length===1&&filter==='review')||(filter==='mixed'&&s.mixed.length===1))nav(0)
          else if(cat!==modalItem.cat||excluded!==(modalItem.state==='ignore')){setCat(-1);setFilter('All')}
        }
        return
      }
      const val=cents(get('amount'))
      if(!val||!get('name'))throw Error('Enter a name and an amount above zero.')
      const item:Item={id:modalItem?.id||uid(),date:get('date'),amount:val*(get('kind')==='refund'?-1:1),cat:+get('cat'),state:get('state') as Item['state'],fromChecking:data.has('fromChecking'),name:get('name'),note:get('note')}
      const dup=p.items.find(x=>x.id!==item.id&&x.amount===item.amount&&x.name.toLowerCase()===item.name.toLowerCase()&&x.state!=='ignore'&&(x.date===item.date||x.state==='pending'))
      if(dup&&item.state!=='ignore'&&!window.confirm('This looks like an existing entry. If a payment cleared, edit the pending row instead. Add a separate purchase anyway?'))return
      if(await save({...p,items:[item,...p.items.filter(x=>x.id!==item.id)]},'Activity saved')){
        setWeek(keyFor(c,item.date));setCat(-1);setFilter('All')
      }
    }else if(modal?.kind==='bill'){
      if(!get('name'))throw Error('Give the bill a name.')
      const when=get('when')||null,cycle=get('cycle')||when?.slice(0,7)||b?.cycle||w.start.slice(0,7)
      const amount=cents(get('amount')),cleared=cents(get('cleared'))??0,stage=get('stage') as Bill['stage']
      if(cleared&&(amount==null||cleared>amount))throw Error('Check the part already reflected in checking.')
      const bill:Bill={id:b?.id||uid(),earlyCheck:get('earlyCheck')||undefined,name:get('name'),when,cycle,amount,cleared,by:get('by'),note:get('note'),stage,
        paySlot:get('slot')||undefined,source:get('source') as Bill['source'],sentState:stage==='sent'?get('sentState') as Bill['sentState']:undefined,
        priority:data.has('priority'),estimate:data.has('estimate'),monthly:data.has('monthly')}
      const existing=p.bills.filter(x=>x.id!==bill.id)
      if(existing.some(x=>x.id.split('~')[0]===bill.id.split('~')[0]&&x.cycle===bill.cycle))throw Error('This bill already has a row for that month. Edit that row instead.')
      const invalidate=[forBill(c,bill),...(b?[forBill(c,b)]:[])]
      if(invalidate.some(k=>k<=keyFor(c,day)))invalidate.push(keyFor(c,day))
      await save({...p,payday:reset(c,invalidate),bills:[...existing,bill]},'Bill updated · review the plan')
    }else if(modal?.kind==='goal'){
      const amount=cents(get('amount')),baseline=cents(get('baseline'))??(!progressType?amount:null)
      if(!get('name')||(progressType&&(!baseline||baseline<=0)))throw Error('Enter a name and a positive savings target.')
      const goal:Goal={id:g?.id||uid(),name:get('name'),savings:progressType,amount,baseline,asof:amount===null?null:(g?.amount===amount?g.asof:day),rate:get('rate')?Number(get('rate')):null,note:get('note')}
      await save({...p,goals:[...p.goals.filter(x=>x.id!==goal.id),goal]},'Progress saved')
    }else if(modal?.kind==='plan'){
      const monthly=get('mode')==='monthly'
      const rates=monthly?emptyRates().map((_,i)=>cents(get('rate'+i))):c.monthly
      const values=monthly?emptyRates():emptyRates().map((_,i)=>cents(get('value'+i)))
      const approved=current&&data.has('approve')
      const cushion=cents(get('cushion')),saving=cents(get('saving')),other=cents(get('other'))
      if(approved&&(!trust||v.bank.available==null))throw Error('Refresh checking before confirming this paycheck.')
      if(approved&&[other,cushion,saving].some(x=>x==null))throw Error('Enter other costs, the cushion and savings. Use 0 where none apply.')
      if(approved&&v.due.early.some(b=>!get('early-'+b.id)))throw Error('Check your possible early drafts before confirming.')
      if(approved&&v.due.open.some(b=>b.stage==='sent'&&b.sentState!=='included'&&!['included','reserve'].includes(get('sent-'+b.id))))throw Error('Check whether each sent payment has been deducted.')
      if(approved&&[0,3].some(i=>(monthly?rates:values)[i]==null))throw Error('Enter groceries and eating out. Use 0 to skip a fund.')
      const bills=p.bills.map((b):Bill=>{
        const choice=get('early-'+b.id)
        if(choice)return {...b,earlyCheck:undefined,paySlot:choice==='later'?b.paySlot:week,
          ...(choice==='included'?{stage:'sent',sentState:'included'}:{})}
        return get('sent-'+b.id)?{...b,sentState:get('sent-'+b.id) as Bill['sentState']}:b
      })
      const cfg:Cycle={...v.cycle,...ratesForSave(c,w,monthly?rates:values,monthly),approved,cushion,saving,other,
        forward:cents(get('forward'))??undefined,essentials:cents(get('essentials'))??undefined,confirmedPay:approved,checkedPayroll:approved?v.pay.latest:undefined}
      const payday={...c,monthly:rates,cycles:{...c.cycles,[week]:cfg}}
      await save({...p,bills,payday},approved?'Paycheck reviewed':'Draft saved')
    }else if(modal?.kind==='schedule'){
      const start=get('start'),next=get('next')
      if(!start||!next||next<=start)throw Error('Confirm both deposit dates in order.')
      const moves={...c.moves,[week]:start,[add(week,14)]:next}
      const settings=reset({...c,moves},[add(week,-14),week,add(week,14)])
      if(await save({...p,payday:settings},'Pay dates updated')){setWeek(keyFor(settings,day));activeWeek.current=keyFor(settings,day)}
    }
   }catch(e){error(e instanceof Error?e.message:'Check the fields.')}
 }
 async function remove(){
    if(!window.confirm('Remove this entry from the tracker? This only changes the plan.'))return
    if(modalItem)await save({...p,items:p.items.filter(i=>i.id!==modalItem.id)},'Entry removed')
    if(g)await save({...p,goals:p.goals.filter(i=>i.id!==g.id)},'Goal removed')
    if(b&&!b.monthly&&!b.id.includes('~'))await save({...p,payday:reset(c,[week,keyFor(c,day)]),bills:p.bills.filter(i=>i.id!==b.id)},'Bill removed')
 }
 const label=modal?.kind==='schedule'?'Pay dates':modal?.kind==='check'?'Check a purchase':modal?.kind==='plan'?'Review paycheck':modal?.kind==='item'?(modalItem?'Edit activity':'Add spending'):modal?.kind==='bill'?(b?'Check a bill':'Add a bill'):modal?.kind==='goal'?(g?'Update progress':'New goal or card'):modal?.kind==='info'?'About your numbers':modal?.kind==='day'?short(modal.day!):'Share this paycheck'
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
   <div className="line"><button onClick={()=>nav(0)} className="brand"><img width={37} height={37} alt="" src="./mark.svg"/>Family Budget</button>
    <div className="actions"><button className="ic" onClick={()=>setHide(!hide)} aria-label={hide?'Show amounts':'Hide amounts'}>{hide?<EyeOff size={19}/>:<Eye size={19}/>}</button><button className="share" onClick={()=>open({kind:'share'})}><Share2 size={17}/>Share</button></div></div>
   <nav aria-label="Main">{tabs.map((v,i)=>{const Icon=icons[i];return <button key={v} aria-current={i===view?'page':undefined} onClick={()=>nav(i)}><Icon size={20}/>{v}</button>})}</nav>
 </header>
 <main>
 {dev&&<p className="warning">Preview · sample data</p>}

 <div className="line title"><h1>{view===0?(current?'This check':'Paycheck'):view===3?'Activity':tabs[view]}</h1>{view!==2?weekNav:<button className="primary" onClick={()=>open({kind:'goal'})}><Plus size={17}/>Goal or card</button>}</div>
 <div className="context"><button className="text subtle" onClick={()=>open({kind:'info'})}><Info size={15}/>{health.last?'Feed checked '+clock(health.last):'Import details'}</button>{reloadButton}</div>
 {view!==2&&!current&&jump('Return to current paycheck',()=>setWeek(keyFor(c,day)))}
 {issue&&<p className="warning notice" role="status">{issue} Check your bank for anything missing. {old&&<button className="text" onClick={()=>read()}>Reload</button>}</p>}
 {v.checkPayroll&&current&&<div className="warning">A second payroll date landed near payday. If the next check arrived early, update Pay dates before reviewing funds. {jump('Pay dates',()=>open({kind:'schedule'}))}</div>}
 {view===0&&<div className="columns homegrid">
   <div className="stack">
    <CashCard v={v} masked={masked} info={()=>open({kind:'info'})} calendar={()=>open({kind:'schedule'})} edit={limits} check={()=>open({kind:'check'})} bills={()=>nav(1)}/>
    <div className="quick"><button className="secondary" onClick={()=>open({kind:'item'})}><Plus size={17}/>Add expense</button><button className="secondary" onClick={()=>open({kind:'schedule'})}><CalendarDays size={17}/>Pay dates</button></div>
    {v.due.open.filter(b=>hints[b.id]&&outstanding(b)!==0).map(b=><button key={b.id} className="nudge review" onClick={()=>open({kind:'bill',bill:b})}><AlertCircle size={19}/><span><b>{b.name} · possible bank match</b><small>{hints[b.id]} Check the reserve before paying again.</small></span></button>)}
    {group('Bills this check',attention.length?<>{attention.map(o=>billLine(o,true))}</>:empty('No open reminders on this check.'),jump('All bills',()=>nav(1)))}
   </div>
   <div className="stack nextQuick">
    <div className="mobileFunds"><Funds v={v} names={names} masked={masked} edit={limits} category={i=>nav(3,i)} sort={seeMixed}/></div>
    <button className="nudge" onClick={()=>{nav(1);setFilter('Next')}}><CalendarDays size={23}/><span><b>Next check · {short(w.next)}</b><small>{masked(v.following.known)} in known reserves{v.following.unknown.length?' + bills to price':''}</small></span><ChevronRight size={17}/></button>
    {s.carried.length>0&&group('Past card holds',<><p className="desc">Clear the hold once covered by a bill or already paid.</p>{s.carried.map(listEntry)}</>)}
    {s.review.length>0&&<button className="nudge review" onClick={seeReview}><CircleHelp size={20}/><span><b>Review transfers ({s.review.length})</b><small>Check whether any belong in a fund.</small></span></button>}
    <button className="nudge" onClick={()=>nav(2)}><PiggyBank size={23}/><span><b>Cards, loans & savings</b><small>Update balances and see progress</small></span></button>
   </div>
 </div>}
 {view===1&&<>
   <div className="line"><button className="primary" onClick={()=>open({kind:'bill'})}><Plus size={18}/>Bill</button>{jump('Review paycheck',limits)}</div>
   <div className="filters">{['Paycheck','Next','All','Open','Sent','Closed'].map(f=><button className={filter===f?'sel':''} onClick={()=>setFilter(f)} key={f}>{f==='Paycheck'?'This check':f==='Next'?'Next check':f}</button>)}</div>
   {filter==='Paycheck'&&v.due.early.map(b=><button key={b.id} className="nudge review" onClick={limits}><AlertCircle size={19}/><span><b>{b.name} · check draft date</b><small>Assigned to a later check. Review a possible earlier withdrawal.</small></span></button>)}
   {['Next','Paycheck'].includes(filter)&&<div className="billnote"><b>{short(filter==='Next'?w.next:w.start)} paycheck · {masked(shown.reduce((sum,item)=>sum+((item.stage==='sent'&&!item.sentState)||(item.stage==='sent'&&item.sentState==='check')?0:outstanding(item)??0),0))} known reserves</b>
   <p>Unpriced items and unverified payments are separate. Open a bill to change the paycheck or confirm a debit.</p></div>}
   <p className="desc">Grouped by bill month. ≈ means estimated. Confirm sent payments with the bank and provider before paying again.</p>
   <div className="columns bills">{[...new Set(shown.map(o=>o.cycle))].sort().map(m=>{const rows=shown.filter(o=>o.cycle===m);return <React.Fragment key={m}>{group(monthName(m),rows.map(x=>billLine(x)),<small>{rows.filter(active).length} open</small>)}</React.Fragment>})}</div>{!shown.length&&empty('No bills in this view.')}
 </>}
 {view===2&&<><p className="desc">Update from statements. Bill payments do not automatically change these balances.</p><div className="goalgrid">{[...p.goals].sort((a,b)=>Number(b.savings)-Number(a.savings)).map(goalCard)}</div>{!p.goals.length&&empty('Add your first savings goal or card.')}</>}
 {view===3&&<>
   {cat>=0&&cat<6&&<div className="billnote"><b>{names[cat]} · {masked(s.spent[cat])} tracked</b><p>{masked(s.posted[cat])} posted · {masked(s.pending[cat])} pending</p>{cat===0&&s.mixed.length>0&&jump('Split mixed purchases',seeMixed)} {jump('Edit funds',limits)}</div>}
 <div className="line tools"><select aria-label="Category" value={cat} onChange={e=>setCat(+e.target.value)}><option value={-1}>All categories</option>{names.map((v,i)=><option key={i} value={i}>{v}</option>)}</select><button className="primary" onClick={()=>open({kind:'item'})}><Plus size={17}/>Add</button></div>
   <div className="filters">{['All','posted','pending','ignore',...(s.review.length?['review']:[]),...(s.mixed.length?['mixed']:[])].map(f=><button className={activeFilter===f?'sel':''} onClick={()=>setFilter(f)} key={f}>{f==='ignore'?'Excluded':f==='review'?'Check':f[0].toUpperCase()+f.slice(1)}</button>)}</div>
   {activeFilter==='mixed'&&<p className="desc">Tap a store to enter the grocery portion or change the whole category. A pending charge may need another check when it posts.</p>}
   {activeFilter==='review'&&<p className="desc">Tap a transfer. It already affects available checking. Uncheck Exclude to count it against a fund.</p>}
   <div className="panel">{entries.length?entries.map(listEntry):empty('No entries for this paycheck.')}</div>
   <p className="desc">Tap an entry to see its source or correct a category. Pending amounts and dates can change. Bank entries update on import.</p>
 </>}
 <footer><ShieldCheck size={15}/> <a className="planlink" href="../index.html?tools=1">More tools & accounts</a> · {saved?'Saved '+new Date(saved).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/Chicago'}):'Ready to use'}</footer>
 </main></div>
 {note&&!modal&&<div className="toast" role="status"><CircleCheck size={18}/>{note}</div>}

 {modal&&<Modal title={label} close={()=>open(null)} saving={saving}>
 {modal.kind==='schedule'&&<form onSubmit={submit}><Schedule v={v} masked={masked}/>{footer('Save pay dates',false)}</form>}
 {modal.kind==='check'&&<PurchaseCheck v={v} names={names} masked={masked} hidden={hide}/>}
 {modal.kind==='info'&&<div className="detail">
 <CashMath v={v} masked={masked}/>
 <p>{health.last?'Last successful feed check '+clock(health.last)+'.':'Import time unavailable.'} {hasRows?'Newest checking entry dated '+editDate(p.snapshot)+'.':''} Sync now asks for changes.</p>
 <a className="secondary full" href="../index.html?tools=1">More tools & accounts</a></div>}
 {modal.kind==='share'&&<div className="detail"><p>Review the text before sharing. It leaves out your bank balances, card details and individual purchases. Share summary sends text. For access on both phones, manage household invites.</p><a className="secondary full" href="../index.html?weekly=invite">Manage household invites</a><pre>{shareText}</pre>
 <button className="primary full" onClick={async()=>{try{if(navigator.share){await navigator.share({text:shareText});open(null)}else{await navigator.clipboard.writeText(shareText);notify('Summary copied');open(null)}}catch(e){if((e as Error).name!=='AbortError')error('Select the text above to copy it manually.')}}}><Share2 size={17}/>Share summary</button>
 <button className="text full" onClick={async()=>{try{await navigator.clipboard.writeText(shareText);notify('Summary copied');open(null)}catch{error('Select the text above to copy it manually.')}}}><Copy size={16}/>Copy text</button>{err&&<p>{err}</p>}</div>}
 {modal.kind==='day'&&<div>{s.rows.filter(x=>x.date===modal.day).map(listEntry)}{!s.rows.some(x=>x.date===modal.day)&&empty('Nothing recorded for this day.')}<button className="primary full" onClick={()=>open({kind:'item',day:modal.day})}>Add expense</button></div>}
 {modal.kind==='item'&&fromBank&&modalItem&&<form onSubmit={submit}>
 <div className="billnote"><b>{modalItem.name} · {masked(Math.abs(modalItem.amount))}{modalItem.amount<0?' credit':''}</b><p>{editDate(modalItem.date)} · {modalItem.note}</p></div>
 <label>Where does this belong?<select name="cat" defaultValue={modalItem.cat}>{names.map((n,i)=><option key={i} value={i}>{n}</option>)}</select></label>
 {mixedItem&&<><Inputs label="Grocery portion of this shopping charge" name="groceries" amount={splitOf(c,modalItem)}/><p className="desc">Leave Shopping selected to split. Enter 0 for no groceries, or change the category above for the whole purchase.</p></>}
 <label className="tick"><input type="checkbox" name="excluded"  defaultChecked={modalItem.state==='ignore'}/>{modalItem.review?'Keep excluded from funds':'Exclude from everyday funds'}</label>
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
 <label className="tick"><input name="fromChecking" type="checkbox" defaultChecked={modalItem?.fromChecking??true}/>Hold this amount in checking for a card payment. Clear it when already covered by a bill or paid separately.</label>
 <label>Note<input name="note"  maxLength={200} defaultValue={modalItem?.note}/></label>
 {footer('Save activity',!!modalItem)}</form>}
 {modal.kind==='plan'&&<form onSubmit={submit}><EditFunds v={v} names={names} masked={masked}/>{footer('Save paycheck',false)}</form>}
 {modal.kind==='bill'&&<form onSubmit={submit}>
 {b&&<div className="billnote"><b>{b.name} · {b.amount===null?'Amount to check':cash(b.amount)}</b><p>{b.note||'Check your latest bill and payment history.'}</p>{hints[b.id]&&<p className="pendingNotice"><b>{hints[b.id]}</b></p>}</div>}
 <label>Payment status<select name="stage" defaultValue={b?.stage||'check'}><option value="check">Needs a check</option><option value="planned">Planned</option><option value="sent">Paid · check posting</option><option value="done">Confirmed paid</option><option value="skip">Not due this cycle</option></select></label>
 <div className="pair"><Inputs name="amount" amount={b?.amount??null} label={b?.stage==='sent'?'Amount sent':'Amount'}/><label>Check by<input name="when" type="date" defaultValue={b?.when??''}/></label></div>
 <label>Possible earlier withdrawal to verify<input type="date" name="earlyCheck" defaultValue={b?.earlyCheck??''}/></label>
 <label>Pay from<select name="slot" defaultValue={b?.paySlot??(b?'':week)}><option value="">Auto · early bills use the check before the 1st</option>
 {[...new Set([...(b?.paySlot?[b.paySlot]:[]),...[-2,-1,0,1,2,3,4].map(n=>add(week,14*n))])].sort().map(k=><option key={k} value={k}>{editDate(actual(c,k))} paycheck</option>)}</select></label>
 <div className="pair"><label>Bill month<input name="cycle" type="month" defaultValue={b?.cycle??''}/></label><label>Payment source<select name="source" defaultValue={b?.source||'checking'}><option value="checking">Checking</option><option value="other">Other funds</option><option value="note">Reminder only</option></select></label></div>
 <label>If sent, is it in available checking?<select name="sentState" defaultValue={b?.sentState||'check'}><option value="check">Check first</option><option value="included">Yes, already reflected</option><option value="reserve">No, reserve the payment</option></select></label>
 <Inputs name="cleared" label="Partial amount already reflected, if any" amount={b?.cleared??null}/>
 <label>Who handles it<select name="by" defaultValue={b?.by??'Household'}>{['Household',...p.names].map(v=><option key={v}>{v}</option>)}</select></label>
 <details open={!b}><summary>{b?'Edit details & reminders':'Bill details'}</summary>
 <label>Name<input name="name" defaultValue={b?.name} maxLength={70} required/></label>
 <label>Notes<textarea name="note" rows={3} maxLength={600} defaultValue={b?.note}/></label>
 <label className="tick"><input type="checkbox" name="estimate" defaultChecked={b?.estimate}/>Estimated date or amount</label>
 <label className="tick"><input type="checkbox" name="priority" defaultChecked={b?.priority}/>Pin to this paycheck while open</label>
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
