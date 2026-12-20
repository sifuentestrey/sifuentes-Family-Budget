# Our week

The new standalone view runs on the existing Family Budget origin. Open `web/week/index.html`. The sign-in and household invitation controls belong to the existing Connect view. The route parameters only select a screen. They cannot create invitations.

The compiled module imports the existing Supabase client. It reads active linked checking accounts for the signed-in membership. It stores shared limits, manual spending, bill reminders, goals and annotations in one household-scoped row. Updates match the last read revision so two screens cannot silently overwrite each other. Bank entries are rebuilt on refresh and never copied into the plan. Fixed bills, account movements and deposits stay visible in Activity outside the spending calculation. Uncertain outgoing transfers reserve their amount until reviewed. Weekly spending includes pending purchases and excludes pending credits. A confirmed weekly limit resets on Friday. Optional category targets and carryover have no effect on the shared ceiling.

The sync button calls the existing household sync function once per request. Success requires a valid response for every returned connection. The oldest successful import among active checking connections determines the timestamp. A failed, missing, running or late import hides the remaining amount. A successful poll cannot guarantee that the bank has released every new purchase. Both phones recheck the shared revision while visible. Bank rows are identified by ID. When the source replaces a pending ID, a one-entry correction may need to be reapplied. Optional exact-merchant rules apply to new imports. No private data is included in the installed app shell. A possible payment match never marks a bill paid. There is no payment API.

Deploy the accompanying migration before activating the link. Keep household records in the database. Never put private data in this directory.

## Rebuilding

The browser bundle is checked in for the static host. Use a temporary checkout with Node 24. From this directory run

```
npm install --no-save --package-lock=false react@19.2.6 react-dom@19.2.6 scheduler@0.27.0 lucide-react@1.31.0 zod@3.25.76 esbuild@0.28.0 tsx@4.22.1
node --import tsx --test src/weekly.test.ts
npx --no-install esbuild src/entry.tsx --bundle --format=esm --target=es2020 --minify --external:../supabase-client.js --external:../refresh-transactions.js --legal-comments=inline --outfile=app.js
```

Keep the bundle and notices together. Publish neither dependencies nor local test fixtures.
