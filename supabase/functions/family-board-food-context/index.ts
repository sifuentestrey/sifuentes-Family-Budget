import {createClient} from 'npm:@supabase/supabase-js@2.117.3';
import {buildHouseholdContext,householdDate} from '../_shared/household-context.js';
import {loadHouseholdPaychecks} from '../_shared/payroll/load-household-paychecks.js';
import {rowToBill} from '../_shared/ingestion/bill-row-mapping.js';
import {tokenHash} from '../family-board-bills/bill-board-bridge.mjs';
import {buildMonthlyBillView,shiftMonth} from '../family-board-bills/smart-bills.mjs';
import {obligationProvidersMatch} from '../_shared/bill-center.js';
import {foodBudgetSummary,householdMoney} from './summary.mjs';
const response=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}});
function equal(a:string,b:string){if(!/^[0-9a-f]{64}$/.test(a)||!/^[0-9a-f]{64}$/.test(b))return false;let diff=0;for(let i=0;i<64;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(async req=>{
 if(req.method!=='POST')return response({error:'Use POST'},405);
 const token=req.headers.get('x-family-board-token')||'';
 if(!/^[0-9a-f]{64}$/.test(token))return response({error:'Unauthorized'},401);
 try{
  const {data:configs,error}=await db.rpc('family_board_bill_bridge_config');
  if(error||configs?.length!==1||!configs[0].enabled||!equal(await tokenHash(token),configs[0].token_sha256||''))return response({error:'Unauthorized'},401);
  const body=await req.json().catch(()=>({}));
  const h=configs[0].household_id,asOf=householdDate(),since=new Date(Date.parse(asOf)-150*86400000).toISOString().slice(0,10);
  // No caller-supplied household or arbitrary query, and never return raw transactions.
  const tx:any[]=[];
  const loadTx=async()=>{for(let offset=0;offset<12000;offset+=500){
   const {data,error}=await db.from('transactions').select('*,categories(name)').eq('household_id',h).gte('posted_date',since).order('posted_date',{ascending:false}).order('id').range(offset,offset+499);
   if(error)throw Error('Transactions unavailable');tx.push(...(data||[]).map(r=>({...r,amount:Number(r.amount),category:r.categories?.name??null})));
   if((data||[]).length<500)return;
  }throw Error('History exceeds safe limit');};
  const boardEvents=async()=>{const events:any[]=[];for(let offset=0;offset<12000;offset+=500){
 const {data,error}=await db.from('family_board_bill_events').select('id,kind,data,created_at').eq('household_id',h).order('created_at',{ascending:true}).order('id').range(offset,offset+499);
 if(error)return {error:true,data:[]};events.push(...(data||[]));if((data||[]).length<500)return {error:false,data:events};
 }return {error:true,data:[]};};
 const [_,billResult,itemResult,targetResult,boardResult]=await Promise.all([loadTx(),
   db.from('bills').select('*').eq('household_id',h),
   db.from('items').select('id,institution_name,status,updated_at,accounts(id,type,current_balance,available_balance)').eq('household_id',h),
   db.from('budget_targets').select('category,amount').eq('household_id',h),
   boardEvents()]);
  if([billResult,itemResult,targetResult].some(x=>x.error))throw Error('Budget unavailable');
  const raw=billResult.data||[],items=itemResult.data||[],targets=Object.fromEntries((targetResult.data||[]).map(t=>[t.category,Number(t.amount)]));
  const bills=raw.filter(b=>b.status!=='ignored').map(rowToBill);
  const suppressions=raw.filter(b=>b.status==='ignored'&&b.raw?.planning?.suppressedRecurring).map(b=>({providerName:b.provider_name}));
  const scoped={from:(table:string)=>({select:(columns:string)=>db.from(table).select(columns).eq('household_id',h)})};
  let paychecks=[],payrollAvailable=true;
  try{paychecks=await loadHouseholdPaychecks(scoped,tx,asOf)}catch{payrollAvailable=false}
  const context=buildHouseholdContext({asOf,items,transactions:tx,rawBills:bills,suppressions,budgetTargets:targets,paychecks});
  // Check the board's independent bill checklist against the same bank history.
  // A missing/unreconciled obligation may constrain dinner, never increase spending room.
  const through=context.plan.budgetWindow.end;
  let boardReview=!!boardResult.error;
  if(!boardReview&&through>asOf){
   const months=[asOf.slice(0,7),shiftMonth(asOf.slice(0,7),1),shiftMonth(asOf.slice(0,7),-1)];
   for(const month of months){
    const view=buildMonthlyBillView({month,asOf,events:boardResult.data||[],transactions:tx,accounts:items.flatMap(i=>i.accounts||[]),source:{available:true,coverageStart:since}});
    for(const row of view.rows){
     if(row.status==='paid'||!row.dueDate||row.dueDate>=through)continue;
     const matched=context.planningBills.some(b=>b.dueDate?.slice(0,7)===row.dueDate.slice(0,7)&&obligationProvidersMatch(b.providerName,row.name)&&!b.paid&&b.status!=='paid');
     if(!matched)boardReview=true;
    }
   }
  }
  const result=foodBudgetSummary(context,items,payrollAvailable);
  if(boardReview&&result.status==='current'){result.status='review';result.cashCheck='review';}
  return response(body?.view==='household'?{...result,money:householdMoney(context,items,boardReview)}:result);
 }catch{return response({error:'Budget context unavailable'},503)}
});