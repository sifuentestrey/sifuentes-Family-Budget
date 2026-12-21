import {strict as a} from 'node:assert'
import {test} from 'node:test'
import {add,expand,type Plan,type Bill,type Item} from './model'
import {balances,delayedBalance,mealCost,ratesForSave,prorate,period,keyFor,forBill,overview,emptyRates,scheduled,parts,fundLedger,bankCents,periodSpend,outstanding,type Account,type Cycle,type Policy} from './payday'
import {feed,forStorage,type Settings} from './ledger'
const k='2025-01-03'
const funds:Cycle={approved:true,cushion:10000,saving:5000,other:0,amounts:[20000,5000,2500,10000,null,null]}
const c:Policy={anchor:k,moves:{},cycles:{[k]:funds},monthly:emptyRates()}
const p:Plan={names:['One','Two'],start:k,snapshot:k,payday:c,bills:[],goals:[],items:[],limits:{},checked:{}}
const acct:Account={id:'a',item_id:'q',type:'checking',available_balance:'1500.05',current_balance:1650.67,institution_name:null,nickname:'Demo',updated_at:''}
const b:Bill={id:'bill',name:'Utilities',by:'Household',stage:'planned',cycle:'2025-01',monthly:true,priority:false,estimate:false,when:add(k,5),note:'',amount:25000}
const row:Item={id:'bank:1',name:'Grocery',amount:4230,cat:0,state:'posted',date:add(k,1),note:''}
function check(plan:Partial<Plan>={},reliable=true,accounts:Account[]=[acct]){
 return overview({...p,...plan},accounts,[{date:k,value:90000}],add(k,2),k,reliable)
}
test('checking uses available cents and excludes savings and expected payroll',()=>{
 const q=check({},true,[acct,{...acct,type:'savings',available_balance:1999}])
 a.equal(q.bank.available,150005);a.equal(q.bank.savings,199900);a.equal(q.bank.current,165067)
 a.equal(q.room,150005-15000-37500)
 a.equal(balances([acct,{...acct,available_balance:null}]).available,null)
 a.equal(bankCents('0.00'),0)
})
test('actual pay dates can shift across a holiday without resetting the rest of the cycle',()=>{
 const cfg={...c,moves:{[k]:add(k,-1)}}
 a.equal(keyFor(cfg,add(k,-1)),k)
 a.equal(period(cfg,add(k,-14)).length,13)
 a.equal(period(cfg,k).length,15)
 a.equal(period(cfg,k).next,add(k,14))
 a.equal(keyFor(cfg,add(k,14)),add(k,14))
})
test('default early-month bill uses the last check before the first, unless assigned explicitly',()=>{
 a.equal(forBill(c,{...b,when:'2025-02-06'}),'2025-01-31')
 a.equal(forBill(c,{...b,when:'2025-02-06',paySlot:'2025-01-17'}),'2025-01-17')
 a.equal(forBill(c,{...b,when:'2025-02-20'}),'2025-02-14')
 a.equal(forBill(c,{...b,when:'2025-08-01'}),'2025-07-18')
})
test('sent amounts stay separate until verified, and reflected payments are not deducted twice',()=>{
 const before=check({bills:[{...b,stage:'sent'}]})
 a.equal(before.room,null);a.equal(before.due.known,0);a.equal(before.due.verify,25000)
 const after=check({bills:[{...b,stage:'sent',sentState:'included'}]})
 a.equal(after.room,check().room)
 a.equal(check({bills:[{...b,stage:'sent',sentState:'reserve'}]}).room,after.room!-25000)
 a.equal(outstanding({...b,cleared:10002}),14998)
 a.equal(outstanding({...b,stage:'done'}),0)
 a.equal(outstanding({...b,source:'other'}),0)
})
test('fund balances include pending purchases once, pending credits never increase funds',()=>{
 const calc=check({items:[row,{...row,id:'bank:2',amount:2350,state:'pending'},{...row,id:'bank:3',amount:-3500,state:'pending'}]})
 a.equal(calc.funds[0].left,13420)
 a.equal(calc.room,check().room!+6580)
 a.equal(check({items:[row]},true,[{...acct,available_balance:1457.75}]).room,check().room)
})
test('unlinked card purchase can reserve cash separately until the statement covers it',()=>{
 const x=check({items:[{...row,id:'unlinked',fromChecking:true}]})
 a.equal(x.room,check().room);a.equal(x.funds[0].left,15770)
})
test('missing cash or approvals, stale feeds and unpriced commitments block remaining figures',()=>{
 a.equal(check({},false).room,null)
 a.equal(check({},true,[{...acct,available_balance:null}]).room,null)
 a.equal(check({payday:{...c,cycles:{}}}).room,null)
 a.equal(check({bills:[{...b,amount:null}],payday:{...c,cycles:{[k]:{...funds,other:null}}}}).room,null)
 a.equal(overview(p,[acct],[],k,k,true).room,null)
 a.equal(overview(p,[acct],[],k,add(k,14),true).room,null)
 a.equal(check({},true,[{...acct,available_balance:20}]).ready,false)
})
test('known recurring early bills regenerate separately with payment decisions cleared',()=>{
 const old={...b,when:'2025-01-05',stage:'sent' as const,paySlot:k,sentState:'included' as const,cleared:100}
 const future=expand([old],k,'2025-03-21')
 a.equal(future.length,3);a.equal(future[1].stage,'check');a.equal(future[1].sentState,undefined)
 a.equal(future[1].paySlot,undefined);a.equal(future[1].cleared,undefined)
 a.equal(scheduled({...p,bills:[old]},c,'2025-01-31',k).known,25000)
})
test('unresolved old bills remain on the active check, closed ones stay in their own month',()=>{
 const older={...b,cycle:'2024-12',when:'2024-12-22',monthly:false}
 a.equal(check({bills:[older]}).due.known,25000)
 a.equal(check({bills:[{...older,stage:'done'}]}).due.known,0)
})
test('monthly targets allocate exact pennies across a three-paycheck month and leap February',()=>{
 const cal={...c,anchor:'2025-01-01'}
 const a1=prorate(31000,period(cal,'2025-01-01'))!
 const a2=prorate(31000,period(cal,'2025-01-15'))!
 const a3=prorate(31000,{...period(cal,'2025-01-29'),next:'2025-02-01'})!
 a.equal(a1+a2+a3,31000)
 a.equal(prorate(20561,{...period(cal,k),start:'2024-02-01',next:'2024-03-01'}),20561)
 a.equal(prorate(31000,period(cal,'2025-01-29')),3000+Math.round(31000*11/28))
})
test('fund overages carry, positive carry expires at month end inside a check',()=>{
 const k2=add(k,14),k3=add(k,28),clone={...c,cycles:{[k]:funds,[k2]:funds,[k3]:funds}}
 const t=fundLedger({...p,items:[{...row,amount:66000}]},clone,k3,'2025-02-02')
 a.equal(t[0].left,-6000);a.equal(t[1].incoming,10000)
 a.equal(t[1].expired,10000+Math.round(5000/14))
 a.equal(t[1].left,5000-Math.round(5000/14))
})
test('a combined essentials floor counts grocery and gas funds toward the same reserve',()=>{
 const q=check({items:[row],payday:{...c,cycles:{[k]:{...funds,essentials:40000}}}})
 a.equal(q.necessities,40000-row.amount);a.equal(q.envelopes,50000-row.amount)
})
test('a split shopping receipt stays one purchase, and a changed price requests review again',()=>{
 const receipt={...row,cat:7,multi:true}
 const split={...c,splits:{[receipt.id]:{total:4230,groceries:3020}}}
 a.equal(parts(split,receipt).reduce((n,x)=>n+x.value,0),4230)
 const result=periodSpend({...p,items:[receipt]},split,period(c,k))
 a.equal(result.spent[0],3020);a.equal(result.spent[7],1210);a.equal(result.mixed.length,0)
 a.equal(periodSpend({...p,items:[{...receipt,amount:6000,resolved:true}]},split,period(c,k)).mixed.length,1)
})
test('saving a new period keeps old settings, annotations and bill assignments without copying bank data',()=>{
 const prior={...p,start:k,matches:{},overrides:{},weekly:{[k]:10000}} as Settings
 const result=forStorage({...prior,items:[row],bills:[{...b,paySlot:k}]},prior,[row])
 a.equal(result.items.length,0);a.equal(result.payday?.anchor,k);a.equal(result.weekly?.[k],10000);a.equal(result.bills[0].paySlot,k)
})
test('a possible early withdrawal blocks cash without moving the bill into both checks',()=>{
 const later={...b,when:add(k,14),paySlot:add(k,14),earlyCheck:add(k,3)}
 const q=check({bills:[later]})
 a.equal(q.room,null);a.equal(q.due.early.length,1);a.equal(q.due.known,0)
 a.equal(check({bills:[{...later,earlyCheck:undefined}]}).room,check().room)
 a.equal(check({bills:[{...later,paySlot:k}]}).due.known,25000)
})
test('unpaid manual holds carry to a new check without hitting new grocery money',()=>{
 const past={...row,date:add(k,-3),id:'manual',fromChecking:true}
 const q=check({items:[past]})
 a.equal(q.ledger.manual,4230);a.equal(q.funds[0].left,20000)
 a.equal(q.room,check().room!-4230)
})
test('saving a check keeps calendar-day defaults flexible but locks overrides',()=>{
 const pc={...c,monthly:[31000,9000,null,6200,null,null]}
 const q=ratesForSave(pc,period(pc,k),[14000,null,null,500,null,null],false)
 a.equal(q.amounts[0],null);a.equal(q.monthly[0],31000);a.equal(q.amounts[3],500)
 a.equal(q.monthly[1],null)
})
test('the household controls dining assumptions, including a no-orders plan',()=>{
 a.equal(mealCost('3',2123),6369)
 a.equal(mealCost('0',2222),0)
 a.equal(mealCost('',2222),null)
 a.equal(mealCost('-2',2222),null)
 a.equal(mealCost('9',null),null)
})
test('a cash reserve for the following payday expires when its bills come due',()=>{
 const following=add(k,14),next={...b,when:add(k,16),paySlot:following}
 const pc={...c,cycles:{[k]:{...funds,forward:7700},[following]:funds}}
 const q=check({bills:[next],payday:pc})
 a.equal(q.following.known,25000)
 a.equal(q.room,check().room!-7700)
 const then=overview({...p,payday:pc,bills:[next]},[acct],[{date:following,value:77000}],following,following,true)
 a.equal(then.reserved,40000)
})
test('old checking balance rows are unsafe even when a feed poll succeeded',()=>{
 const at=Date.parse('2025-01-03T12:00:00Z')
 const bank={...acct,updated_at:new Date(at).toISOString()}
 a.equal(delayedBalance([bank],at+60000),false)
 a.equal(delayedBalance([bank],at+151*60000),true)
 a.equal(delayedBalance([acct],at),true)
})
test('an early second paycheck pauses the last plan before it can inflate free cash',()=>{
 const d=add(k,13)
 const pay=[{date:k,value:130000},{date:d,value:130000}]
 a.equal(overview(p,[acct],pay,d,k,true).room,null)
 const shifted={...c,moves:{[add(k,14)]:d}}
 a.equal(keyFor(shifted,d),add(k,14))
 a.equal(overview({...p,payday:shifted},[acct],pay,d,add(k,14),true).room,null)
})
test('mixed-store tags still ask for a grocery split unless the household decided',()=>{
 const purchase={id:'xyz',account_id:'1',posted_date:k,amount:'18.09',payee:'Target',pending:false,parent_transaction_id:null,is_income:false,is_transfer:false,pfc_detailed:'FOOD_AND_DRINK_GROCERIES'}
 const cfg={...p,start:k,overrides:{},matches:{}} as Settings
 const {items}=feed([purchase],cfg,k)
 a.equal(periodSpend({...p,items},c,period(c,k)).mixed.length,1)
 const corrected=feed([purchase],{...cfg,overrides:{'bank:xyz':{cat:0,excluded:false}}},k)
 a.equal(corrected.items[0].cat,0)
})
