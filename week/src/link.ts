import { type Item, type Plan, today } from './model'
import {feed,forStorage,type Settings,type Purchase} from './ledger'
// Reuse the existing sign-in on this host. No account key, user identifier,
// balance, provider token or personal transaction is part of this module.
// @ts-ignore -- module provided by the hosting project
import {supabase as db} from '../web/supabase-client.js'
let context:{user:string,id:string,cfg:Settings,bank:Item[],revision:number}|null=null
let previous=''
db.auth.onAuthStateChange((event:string,session:{user:{id:string}}|null)=>{
 const next=session?.user?.id??''
 if(event==='SIGNED_OUT'||(previous&&next!==previous))location.replace('../web/index.html?weekly=return')
 previous=next
})
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
export async function getPlan(){
 const {data:{session}}=await db.auth.getSession()
 if(!session){location.replace('../web/index.html?weekly=return');throw new Error('Sign in first.')}
 const user=session.user.id
 const {data:members,error}=await db.from('household_members').select('household_id').eq('user_id',user).limit(2)
 if(error||members?.length!==1)throw new Error('Open Family Budget and check household membership.')
 const id=members[0].household_id
 const [info,accounts]=await Promise.all([
  db.from('weekly_household_plans').select('body,revision,updated_at').eq('household_id',id).maybeSingle(),
  db.from('accounts').select('id,updated_at').eq('household_id',id).eq('type','checking').eq('is_active',true)
 ])
 if(info.error||accounts.error)throw new Error('Unable to read this household. Please retry.')
 const now=today(), cfg:Settings=info.data?.body??{names:['Partner 1','Partner 2'],snapshot:now,start:now,goals:[],bills:[],items:[],limits:{},checked:{},matches:{},overrides:{}}
 const ids=(accounts.data||[]).map((a:{id:string})=>a.id)
 const rows:Purchase[]=[]
 if(ids.length)for(let offset=0;;offset+=500){
   const tx=await db.from('transactions').select('id,account_id,posted_date,payee,amount,pending,parent_transaction_id,is_income,is_transfer,categories(name,kind)').eq('household_id',id).in('account_id',ids).gte('posted_date',cfg.start).lte('posted_date',now).order('posted_date',{ascending:false}).order('id').range(offset,offset+499)
   if(tx.error||!tx.data)throw new Error('Bank activity could not load. Check the connection in Family Budget.')
   rows.push(...tx.data)
   if(tx.data.length<500)break
 }
 const {items,hints}=feed(rows,cfg,now)
 const snapshot=rows.map(x=>x.posted_date).sort().pop()??cfg.snapshot
 const revision=info.data?.revision||0
 if(previous&&user!==previous)throw Error('Please refresh.')
 if(!context||context.revision<=revision)context={user,id,cfg,bank:items,revision}
 return {plan:{...cfg,snapshot,items:[...items,...cfg.items]},revision,saved:info.data?.updated_at??null,dev:false,hints,linked:ids.length>0&&rows.length>0}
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
 ctx.bank=plan.items.filter(i=>i.id.startsWith('bank:'))
 return {saved:result.data.updated_at,revision:result.data.revision}
}
