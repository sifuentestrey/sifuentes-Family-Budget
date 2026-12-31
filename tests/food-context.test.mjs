import test from 'node:test';import assert from 'node:assert/strict';
import {foodBudgetSummary} from '../supabase/functions/family-board-food-context/summary.mjs';
const c={asOf:'2027-01-04',dataHealth:{stale:false},plan:{budgetWindow:{end:'2027-01-15',provisional:false},facts:{checking:{accountCount:1,available:5000}},diagnostics:{checkingBalanceIsAvailable:true},allowances:[{category:'Groceries',left:80,provisional:false},{category:'Dining Out',left:42.50,provisional:false}],attention:[]}};
test('real targets only; no raw bank info',()=>{let r=foodBudgetSummary(c,[{status:'good'}]);assert.equal(r.diningCents,4250);assert.equal(r.groceriesCents,8000);assert.equal(r.status,'current');assert.equal(r.cashCheck,'notGuaranteed');assert.ok(!('checking' in r));});
test('stale/estimated targets fail closed',()=>{let r=foodBudgetSummary(c,[{status:'error'}]);assert.equal(r.diningCents,null);assert.equal(r.status,'stale');const b=structuredClone(c);b.plan.allowances[1].suggested=true;assert.equal(foodBudgetSummary(b,[{status:'good'}]).diningCents,null);});
test('bill gap is review, not available cash',()=>{const b=structuredClone(c);b.plan.attention=[{type:'budget_cash_gap'}];assert.equal(foodBudgetSummary(b,[{status:'good'}]).status,'review');});

import {householdMoney} from '../supabase/functions/family-board-food-context/summary.mjs';
test('whole-board projection does not expose raw data and withholds spendable figures when bills need review',()=>{
 const x=structuredClone(c);x.plan.forecasts={nextPaycheck:{date:'2027-01-15',status:'estimated'}};x.plan.facts.dueBeforeNextPayday={total:100,bills:[{providerName:'Electric',dueDate:'2027-01-06',amountDue:100,paid:false}]};x.plan.diagnostics.projectedCheckingAtPayday=4900;
 const m=householdMoney(x,[{status:'good'}]);assert.equal(m.checkingCents,500000);assert.equal(m.billsBeforeCents,10000);assert.equal(m.nextPayday,'2027-01-15');assert.equal(m.bills[0].name,'Electric');assert.equal(householdMoney(x,[{status:'good'}],true).afterKnownBillsCents,null);assert.equal(householdMoney(x,[{status:'bad'}]).checkingCents,null);
});