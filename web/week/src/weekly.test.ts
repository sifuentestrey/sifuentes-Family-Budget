import { strict as a } from 'node:assert'
import { test } from 'node:test'
import {feed,forStorage,type Purchase,type Settings} from './ledger'
import {add,friday,stats,expand,cents,model,type Bill,type Plan} from './model'
const cfg:Settings={names:['Pat','Jo'],snapshot:'2024-03-21',items:[],bills:[],goals:[],checked:{},limits:{},overrides:{},matches:{},start:'2024-03-01'}
const tx:Purchase={id:'x',posted_date:'2024-03-18',amount:'12.38',account_id:'a',payee:'Restaurant',is_income:false,is_transfer:false,pending:false,parent_transaction_id:null,categories:{name:'Dining Out',kind:'variable'}}
const run=(...rows:Purchase[])=>feed(rows,cfg,'2024-03-21').items
test('week runs Friday through Thursday',()=>{a.equal(friday('2024-03-21'),'2024-03-15');a.equal(friday('2024-03-22'),'2024-03-22')})
test('amounts use cents and preserve blanks',()=>{a.equal(cents(''),null);a.equal(cents('0'),0);a.equal(cents('12.38'),1238);a.throws(()=>cents('2.123'))})
test('matched pending is replaced, distinct equal receipts remain',()=>{const rows=run({...tx,pending:true},tx,{...tx,id:'z'});a.equal(rows.length,2);a.equal(rows[0].state,'posted')})
test('account transfers, deposits, fixed bills and split parents stay out',()=>{
  const rows=run({...tx,id:'a',is_income:true},{...tx,id:'b',is_transfer:true},{...tx,id:'c',categories:{kind:'fixed'}},tx,{...tx,id:'child',parent_transaction_id:'x'})
  a.deepEqual(rows.map(r=>r.id),['bank:child'])
})
test('refund and pending are separated while categories count each once',()=>{
 const s=stats({...cfg,items:run(tx,{...tx,id:'y',amount:'-2.16'},{...tx,id:'z',pending:true})},'2024-03-15')
 a.equal(s.posted,1022);a.equal(s.pending,1238);a.equal(s.spend[3]+s.hold[3],2260)
})
test('a draft never becomes a funded limit on its own',()=>{
 const p={...cfg,limits:{'2024-03-15':[null,null,null,1000,null,null]}}
 a.equal(stats(p,'2024-03-15').caps[3],null)
})
test('overspending survives payday and month change while positive amounts expire',()=>{
 const l=[null,null,null,1000,null,null]
 const p={...cfg,items:run(tx),checked:{'2024-03-15':true,'2024-03-22':true},limits:{'2024-03-15':l,'2024-03-22':l}}
 a.equal(stats(p,'2024-03-22').caps[3],762);a.equal(stats(p,'2024-03-29').carry[3],762)
 a.equal(stats(p,'2024-04-05').carry[3],0);a.equal(stats({...p,checked:{'2024-03-15':true}},'2024-04-05').carry[3],-238)
})
test('annotations are stored separately, never copy feed transactions',()=>{
 const bank=run(tx);const body=forStorage({...cfg,items:[{...bank[0],cat:2}]},cfg,bank)
 a.equal(body.items.length,0);a.equal(feed([tx],body,cfg.snapshot).items[0].cat,2)
 a.equal(feed([],body,cfg.snapshot).items.length,0)
})
test('bank match suggests, never confirms a payment',()=>{
 const bill:Bill={id:'q',name:'Bill',by:'Pat',cycle:'2024-03',note:'',when:'2024-03-19',stage:'sent',monthly:false,priority:true,amount:1238,estimate:false}
 const result=feed([tx],{...cfg,bills:[bill],matches:{q:'restaurant'}},cfg.snapshot)
 a.ok(result.hints.q);a.equal(bill.stage,'sent')
})
test('new monthly reminders do not inherit paid status, or duplicate',()=>{
 const b:Bill={id:'q',name:'Bill',by:'Pat',cycle:'2024-01',note:'',when:'2024-01-31',stage:'done',monthly:true,priority:false,amount:null,estimate:false}
 const rows=expand([b],'2024-01-28');a.equal(rows[1].when,'2024-02-29');a.equal(rows[1].stage,'check');a.equal(rows[1].amount,null);a.equal(expand(rows,'2024-01-28').length,2)
})

import {freshness,syncResult} from './freshness'
import {classify} from './ledger'
import {recap} from './model'

const w='2024-03-15'
function planned(rows:Purchase[],config:Settings=cfg){
 const {items,excluded}=feed(rows,config,'2024-03-21')
 return {...config,items:[...items,...excluded],checked:{[w]:true},weekly:{[w]:5000}}
}
test('all included purchases, even mixed retailers, use the same ceiling without targets',()=>{
 const rows=[tx,{...tx,id:'u',categories:null,payee:'Supermarket',amount:'10.32',pending:true}]
 const plan=planned(rows)
 a.equal(stats(plan,w).left,2730);a.equal(stats(plan,w).hold[6],1032)
 a.equal(stats({...plan,checked:{}},w).left,null);a.equal(stats(plan,add(w,7)).left,null)
 a.equal(stats({...plan,weekly:{[w]:0}},w).left,-2270)
 a.doesNotMatch(recap(plan,w,false),/ left| over/)
})
test('incoming transfers that lack a match are not refunds',()=>{
 const plan=planned([tx,{...tx,id:'u',amount:'-35.89',pfc_detailed:'TRANSFER_IN_TRANSFER_IN_FROM_APPS',categories:null},
  {...tx,id:'v',amount:'-10',pfc_primary:'TRANSFER_IN',categories:null}])
 a.equal(stats(plan,w).posted,1238);a.equal(stats(plan,w).left,3762)
 a.equal(plan.items.filter(i=>i.state==='ignore').length,2)
})
test('a pending credit cannot increase room, a posted one cannot raise the ceiling',()=>{
 const refund={...tx,id:'credit',amount:'-240',pending:true}
 let x=stats(planned([tx,refund]),w)
 a.equal(x.pending,0);a.equal(x.creditWaiting,24000);a.equal(x.left,3762)
 x=stats(planned([tx,{...refund,pending:false}]),w)
 a.equal(x.left,5000);a.equal(x.posted,-22762)
})
test('a possible outbound transfer reserves its amount until the household decides',()=>{
 const r={...tx,id:'r',is_transfer:true,amount:'13.32',pfc_primary:'TRANSFER_OUT'}
 const plan=planned([r]),s=stats(plan,w)
 a.equal(s.pending+s.posted,0);a.equal(s.reserved,1332);a.equal(s.left,3668)
 const dismissed=forStorage({...plan,items:[{...plan.items[0],review:false}]},cfg,plan.items)
 a.equal(stats(planned([r],dismissed),w).left,5000)
 const counted=forStorage({...plan,items:[{...plan.items[0],review:false,state:'posted'}]},cfg,plan.items)
 const x=stats(planned([r],counted),w)
 a.equal(x.posted,1332);a.equal(x.reserved,0);a.equal(x.left,3668)
})
test('linked transfers, card payments, deposits and bills are visible but outside the plan',()=>{
 const s=stats(planned([{...tx,is_income:true,amount:-220},{...tx,id:'cc',pfc_detailed:'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT'},
  {...tx,id:'b',categories:{kind:'fixed'}},{...tx,id:'p',is_transfer:true,transfer_pair_id:'other'}]),w)
 a.equal(s.rows.length,4);a.equal(s.reserved+s.used,0);a.equal(s.left,5000)
})
test('feed detail outranks merchant keywords unless a person corrected the label',()=>{
 const fuel={...tx,categories:{name:'Groceries'},pfc_detailed:'TRANSPORTATION_GAS'}
 a.equal(classify(fuel),1);a.equal(classify({...fuel,manually_categorized:true}),0)
 a.equal(classify({...tx,categories:{name:'Gas'},pfc_detailed:'GENERAL_MERCHANDISE_CONVENIENCE_STORES'}),6)
 a.equal(classify({...tx,pfc_detailed:'GENERAL_MERCHANDISE_SUPERSTORES'}),7)
 a.equal(classify({...tx,pfc_detailed:'MEDICAL_PRIMARY_CARE'}),8)
})
test('a saved merchant rule is exact, shared on reload, prospective and subordinate to an item edit',()=>{
 const newer={...tx,created_at:'2024-03-19T10:00:00Z',payee:'Restaurant'}
 const rule={from:'2024-03-19',after:'2024-03-19T08:00:00Z',cat:2}
 const saved=forStorage({...cfg,merchantRules:{'merchant:restaurant':rule}},cfg,[])
 const rows=feed([newer,{...newer,id:'old',created_at:'2024-03-19T07:00:00Z'},{...newer,id:'other',payee:'Restaurant Express'}],saved,'2024-03-21')
 a.deepEqual(rows.items.map(i=>i.cat),[2,3,3])
 a.equal(feed([newer],{...saved,overrides:{'bank:x':{cat:4,excluded:false}}},'2024-03-21').items[0].cat,4)
 a.equal(saved.items.length,0)
})
test('posting after a tip uses the new amount once, including after a single edit',()=>{
 const hold={...tx,pending:true,amount:'8.02'}
 const first=planned([hold])
 const saved=forStorage({...first,items:[{...first.items[0],cat:5}]},cfg,first.items)
 const posted=planned([hold,tx],saved)
 const s=stats(posted,w)
 a.equal(s.spend[5],1238);a.equal(s.pending,0);a.equal(s.left,3762)
 a.equal(stats(planned([]),w).left,5000)
})
test('a failed feed or partial sync can never look successful',()=>{
 a.throws(()=>syncResult({synced:[{error:'failure'}]}))
 a.throws(()=>syncResult({synced:[{added:0,removed:0,modified:0},{error:'no'}]}))
 a.throws(()=>syncResult({synced:[]}))
 a.throws(()=>syncResult({synced:[{}]}))
 a.match(syncResult({synced:[{added:0,removed:0,modified:0}]}),/No new/)
 a.match(syncResult({synced:[{added:0,removed:0,modified:1}]}),/Updates/)
})
test('checking age comes from the weakest successful link, including quiet accounts',()=>{
 const now=Date.parse('2024-03-20T12:00:00Z'),sources=[{id:'u',status:'good'}]
 const log=(minutes:number)=>({status:'success',started_at:new Date(now-minutes*60000-5000).toISOString(),finished_at:new Date(now-minutes*60000).toISOString()})
 a.equal(freshness(sources,[[log(44)]],now).warning,'')
 a.ok(freshness(sources,[[]],now).warning)
 a.ok(freshness(sources,[[{...log(3),status:'error'},log(25)]],now).warning)
 a.ok(freshness(sources,[[{...log(1),status:'running'},log(12)]],now).running)
 a.ok(freshness(sources,[[{...log(25),status:'running'},log(36)]],now).warning)
 const x=freshness(sources.concat({id:'v',status:'good'}),[[log(7)],[log(165)]],now)
 a.ok(x.warning);a.equal(x.last,log(165).finished_at)
 a.ok(freshness([{id:'u',status:'login_required'}],[[log(10)]],now).warning)
})
test('a zero dollar inquiry stays visible for comparison and does not change spending',()=>{
 const plan=planned([{...tx,amount:'0.00'}])
 a.equal(plan.items.length,1);a.equal(plan.items[0].state,'ignore')
 a.equal(stats(plan,w).left,5000)
 a.throws(()=>planned([{...tx,amount:''}]))
})
