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
