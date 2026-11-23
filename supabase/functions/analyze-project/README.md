# analyze-project

Edge Function for NEXUM Phase 4. Runs the rule engine over a project's records
and applies the findings via the `apply_analysis` RPC.

The engine is **not** imported from `/shared/engine` at deploy time: it is
generated into `supabase/functions/_shared/engine` by `npm run sync:engine`
(runs automatically before `npm test` and `npm run build`). The folder starts
with `_`, so Supabase CLI does not try to deploy it as its own function.
`shared/engine/__tests__/sync.test.ts` fails if the copy drifts.

Deploy:

```
npm run sync:engine
supabase functions deploy analyze-project
```

Contract:

- `OPTIONS` → `204` with CORS headers (no auth, no body parse).
- `POST { "ping": true }` → `{ ok: true, rules_version, function }`, no auth.
- `POST { "project_id": "<uuid>" }` with an `Authorization` header → runs the
  engine. Requires `SUPABASE_URL` and `SUPABASE_ANON_KEY` (provided by runtime).
- Errors return JSON `{ error: "..." }` only; full errors (message + stack) go
  to `console.error` under `[analyze-project]`, visible in
  `supabase functions logs analyze-project`.
