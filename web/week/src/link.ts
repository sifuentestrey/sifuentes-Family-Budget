import {bankCents,delayedBalance,type Deposit, type Account} from './payday'
import { type Item, type Plan, add, today } from './model'
import {feed,forStorage,type Settings,type Purchase} from './ledger'
import {freshness,syncResult,type Source,type Log} from './freshness'
// External modules served by the existing signed-in Family Budget host.
// @ts-ignore
import {supabase as db} from '../supabase-client.js'
// @ts-ignore
import {requestTransactionSync} from '../refresh-transactions.js'
let context:{user:string,id:string,cfg:Settings,bank:Item[],revision:number,purchases:Purchase[],links:string[],lastAttempt:string}|null=null
let previous=''
db.auth.onAuthStateChange((event:string,session:{user:{id:string}}|null)=>{
 const next=session?.user?.id??''
 if(event==='SIGNED_OUT'||(previous&&next!==previous)){context=null;location.replace('../index.html?weekly=return')}
 previous=next
})
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})

export async function importFeed(){
  // A direct tap requests the existing household-scoped sync. Polling only
  // checks saved data. A partial error may be returned even with HTTP 200.
  return syncResult(await requestTransactionSync())
}
export async function changed(){
  if(!context)return true
  const ctx=context
  const [plan,sync]=await Promise.all([
    db.from('weekly_household_plans').select('revision').eq('household_id',ctx.id).maybeSingle(),
    ctx.links.length?db.from('sync_log').select('started_at').eq('household_id',ctx.id).in('item_id',ctx.links)
      .order('started_at',{ascending:false}).limit(1):null
  ])
  return !!plan.error||!!sync?.error||(plan.data?.revision||0)!==ctx.revision||
    (sync?.data?.[0]?.started_at??'')!==ctx.lastAttempt
}
export async function getPlan(){
 const {data:{session}}=await db.auth.getSession()
 if(!session){location.replace('../index.html?weekly=return');throw new Error('Sign in first.')}
 const user=session.user.id
 const {data:members,error}=await db.from('household_members').select('household_id').eq('user_id',user).limit(2)
 if(error||members?.length!==1)throw new Error('Open Family Budget and check household membership.')
 const id=members[0].household_id
 const [info,accounts]=await Promise.all([
  db.from('weekly_household_plans').select('body,revision,updated_at').eq('household_id',id).maybeSingle(),
  db.from('accounts').select('id,item_id,type,nickname,institution_name,current_balance,available_balance,updated_at').eq('household_id',id).in('type',['checking','savings']).eq('is_active',true)
 ])
 if(info.error||accounts.error)throw new Error('Unable to read this household. Please retry.')
 const now=today(), cfg:Settings=info.data?.body??{names:['Partner 1','Partner 2'],snapshot:now,start:now,goals:[],bills:[],items:[],limits:{},checked:{},matches:{},overrides:{}}
 const accountRows:Account[]=accounts.data??[]
 const checking=accountRows.filter(a=>a.type==='checking')
 const ids=checking.map(a=>a.id)
 const links=[...new Set<string>(checking.map(a=>a.item_id).filter((id):id is string=>!!id))]
 let lastAttempt=''
 async function status(){
   try{
     const [sources,...logs]=await Promise.all([
       db.from('items').select('id,status').eq('household_id',id).in('id',links),
       ...links.map(item=>db.from('sync_log').select('status,started_at,finished_at').eq('household_id',id)
        .eq('item_id',item).order('started_at',{ascending:false}).limit(12))
     ])
     lastAttempt=logs.map((r:{data:Log[]|null})=>r.data?.[0]?.started_at??'').sort().pop()??''
     return freshness(links.map(key=>sources.data?.find((s:Source)=>s.id===key)??{id:key,status:'unknown'}),
       logs.map((log:{data:Log[]|null})=>log.data??[]),Date.now())
   }catch{return {last:null,warning:'Import status unavailable.',running:false}}
 }
 async function loadRows(){
   const rows:Purchase[]=[]
   if(ids.length)for(let offset=0;;offset+=500){
     const tx=await db.from('transactions').select('id,account_id,created_at,posted_date,payee,raw_description,amount,pending,parent_transaction_id,is_income,is_transfer,transfer_pair_id,pfc_primary,pfc_detailed,manually_categorized,categorized_by,categories(name,kind)').eq('household_id',id).in('account_id',ids).gte('posted_date',cfg.start).lte('posted_date',now).order('posted_date',{ascending:false}).order('id').range(offset,offset+499)
     if(tx.error||!tx.data)throw new Error('Bank activity could not load. Check the connection in Family Budget.')
     rows.push(...tx.data)
     if(tx.data.length<500)break
   }
   return rows
 }
 const [rows,health,olderPay]:[Purchase[],import('./freshness').FeedStatus,any]=await Promise.all([loadRows(),links.length?status():freshness([],[],Date.now()),
   ids.length&&cfg.start>add(now,-105)?db.from('transactions').select('posted_date,amount').eq('household_id',id)
     .in('account_id',ids).eq('pending',false).eq('pfc_detailed','INCOME_SALARY')
     .gte('posted_date',add(now,-105)).lt('posted_date',cfg.start).order('posted_date',{ascending:false}).limit(12):null
 ])
 if(!health.warning&&delayedBalance(checking,Date.now()))health.warning='The checking balance has not refreshed recently.'
 const deposits:Deposit[]=rows.filter(x=>!x.pending&&x.pfc_detailed==='INCOME_SALARY'&&Number(x.amount)<0).map(x=>({date:x.posted_date,value:-bankCents(x.amount)!}))
 for(const entry of olderPay?.data||[])if(Number(entry.amount)<0)deposits.push({date:entry.posted_date,value:-bankCents(entry.amount)!})
 const {items,excluded,hints}=feed(rows,cfg,now)
 const bank=[...items,...excluded]
 const snapshot=rows.map(x=>x.posted_date).sort().pop()??cfg.snapshot
 const revision=info.data?.revision||0
 if(previous&&user!==previous)throw Error('Please refresh.')
 return {plan:{...cfg,snapshot,items:[...bank,...cfg.items]},revision,saved:info.data?.updated_at??null,dev:false,hints,
   linked:links.length>0,health,hasRows:rows.length>0,accounts:accountRows,deposits,
   accept:()=>{context={user,id,cfg,bank,revision,purchases:rows,links,lastAttempt}}}
}
export async function putPlan(plan:Plan,revision:number){
 const ctx=context
 const {data:{session}}=await db.auth.getSession()
 if(!ctx||ctx.user!==session?.user?.id||ctx.revision!==revision)throw Error('Close and reload before editing.')
 const body=forStorage(plan,ctx.cfg,ctx.bank),updated_at=new Date().toISOString()
 const value={revision:revision+1,updated_at,body}
 const table=db.from('weekly_household_plans')
 const result=await (revision?table.update(value).eq('household_id',ctx.id).eq('revision',revision):table.insert({...value,household_id:ctx.id})).select('revision,updated_at').maybeSingle()
 if(!result.data||result.error)throw Error('Save not confirmed. Close and reload to check for changes from the other phone.')
 ctx.cfg=body;ctx.revision=result.data.revision
 const {items,excluded}=feed(ctx.purchases,body,today())
 ctx.bank=[...items,...excluded]
 return {saved:result.data.updated_at,revision:result.data.revision,plan:{...plan,items:[...ctx.bank,...body.items]}}
}
