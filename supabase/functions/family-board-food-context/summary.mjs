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