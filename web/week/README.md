# Family Budget · Paycheck home

The app opens at `web/week/index.html` to preserve existing bookmarks. Sign-in and household invitations use the existing Connect screen. `web/index.html?tools=1` opens the other account tools. Navigation alone cannot create an invitation or move money.

The browser uses the existing authenticated client and the household row in `weekly_household_plans`. This view requires the original household plan migration. Its optional `body.payday` settings hold the biweekly schedule, exceptions, monthly rates, per-check plans and receipt splits. Amounts in the plan are integer cents. The source supplies account values in dollars. A revision check prevents one phone from silently overwriting changes from the other. Both phones poll for changes while visible. The bundle and public files contain no household data.

Available checking is the starting point. Savings, expected deposits and pending credits never top up spending power. A confirmed plan protects outstanding bills, other obligations, savings, a cash buffer, unlinked card holds and remaining funds. Pending debits count against their fund, without another debit to checking. An essentials minimum overlaps its member funds. A missing balance, an unverified early draft or sent payment, or a late or failed import withholds the result. A deficit shows as a gap. Possible payment matches are informational. Receipts may need review when a pending ID or amount changes.

Bills due in the first seven days default to the last check before the first. Edit the bill to choose a different check. The schedule supports moving a single deposit date for holidays. Monthly amounts are allocated by calendar day, including months with three checks. A positive category balance expires at month end and overspending carries forward. Each check starts as a draft.

The sync action invokes the existing household function. The oldest successful import among active checking connections determines the timestamp. An import can only show activity released by the bank. Only manual entries and household choices persist in the plan. The bank ledger is rebuilt on refresh.

## Rebuilding

The browser bundle is checked in for the static host. Use a temporary checkout with Node 24. From this directory run

```
npm install --no-save --package-lock=false react@19.2.6 react-dom@19.2.6 scheduler@0.27.0 lucide-react@1.31.0 zod@3.25.76 esbuild@0.28.0 tsx@4.22.1
node --import tsx --test src/*.test.ts
npx --no-install esbuild src/entry.tsx --bundle --format=esm --target=es2020 --minify --external:../supabase-client.js --external:../refresh-transactions.js --legal-comments=inline --outfile=app.js
```

Keep the bundle and notices together. Publish neither dependencies nor local test fixtures.
