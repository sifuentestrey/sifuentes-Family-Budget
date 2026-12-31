// Deliberately export a narrow planning view, never balances, paystubs or transactions.
export function foodBudgetSummary(context,items,payrollAvailable=true){
 const p=context.plan,now=context.asOf,through=p.budgetWindow?.end;
 const validWindow=!!through&&through>now&&!p.budgetWindow.provisional;
 const healthy=items.length>0&&items.every(i=>i.status==='good')&&!context.dataHealth.stale&&p.facts.checking.accountCount>0&&p.diagnostics.checkingBalanceIsAvailable;
 const allowance=(category)=>{const a=p.allowances.find(x=>x.category===category);
  return a&&!a.suggested&&!a.provisional&&validWindow&&healthy&&Number.isFinite(a.left)?Math.max(0,Math.round(a.left*100)):null;};
 const gaps=p.attention.some(a=>['coverage_gap_before_payday','budget_cash_gap','bill_payment_review','future_funding_gap'].includes(a.type));
 return {version:1,asOf:now,checkedAt:new Date().toISOString(),through:validWindow?through:null,
  status:!healthy?'stale':!validWindow?'uncertain':gaps?'review':'current',
  diningCents:allowance('Dining Out'),groceriesCents:allowance('Groceries'),payrollAvailable,
  // No amount is represented as discretionary cash; approved category targets are not cash.
  cashCheck:gaps?'review':'notGuaranteed'};
}
// A private parent-only projection of the same authoritative plan. These
// amounts are facts/forecasts, not a permission to spend or an action.
export function householdMoney(context,items,boardReview=false){
 const p=context.plan,healthy=items.length>0&&items.every(i=>i.status==='good')&&!context.dataHealth.stale&&p.facts.checking.accountCount>0&&p.diagnostics.checkingBalanceIsAvailable;
 const cents=v=>Number.isFinite(v)?Math.round(v*100):null;
 const next=p.forecasts.nextPaycheck;
 const bills=p.facts.dueBeforeNextPayday.bills.filter(b=>!b.paid);
 const due=bills.slice(0,12).map(b=>({name:String(b.providerName||b.name||'Bill').slice(0,100),dueDate:b.dueDate,amountCents:cents(b.amountDue),confidence:b.confidence||'unknown',source:b.amountSource||'unknown'}));
 const known=healthy&&!!next&&!boardReview&&!p.attention.some(a=>a.type==='bill_payment_review');
 return {asOf:context.asOf,bankFresh:healthy,nextPayday:next?.date||null,paydayStatus:next?.status||'unknown',
  checkingCents:healthy?cents(p.facts.checking.available):null,billsBeforeCents:known?cents(p.facts.dueBeforeNextPayday.total):null,
  afterKnownBillsCents:known?cents(p.diagnostics.projectedCheckingAtPayday):null,
  billReview:boardReview||!known||p.attention.some(a=>a.type==='coverage_gap_before_payday'),
  bills:due,billsOmitted:Math.max(0,bills.length-due.length),
  allowances:p.allowances.filter(a=>!a.suggested&&!a.provisional&&healthy).map(a=>({category:a.category,leftCents:cents(a.left)}))};
}

export function boardBillCovered(row,planningBills,match){
 if(!Number.isSafeInteger(row.remainingCents)||row.remainingCents<=0)return false;
 return planningBills.some(b=>b.dueDate?.slice(0,7)===row.dueDate?.slice(0,7)&&match(b.providerName,row.name)&&!b.paid&&b.status!=='paid'&&Number.isFinite(Number(b.amountDue))&&Math.round(Number(b.amountDue)*100)>=row.remainingCents);
}
