# NEXUM — Phase 3 (Ingestion)

NEXUM is an AI-powered Project Continuity Platform. Phase 0 shipped the application shell
(theme, routing, UI primitives, Supabase auth). Phase 1 added the Postgres schema, row level
security, workspaces and project management. Phase 2 added the synthetic ShopSphere dataset, the
one-click demo loader and the reusable record/evidence components. Phase 3 adds multi-file
upload with per-format previews and two import paths: **Import** and **Dunk it**.

## Stack

- React + Vite + TypeScript (strict)
- Tailwind CSS driven by CSS variables
- React Router
- Supabase (`@supabase/supabase-js`) for auth and Postgres
- lucide-react icons
- Inter (UI) and JetBrains Mono (IDs, code)

## Run locally

```bash
npm install
cp .env.example .env
# fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```

Without a `.env` the app shows a full-screen setup message instead of crashing.

## Supabase setup

1. Create a project at [supabase.com](https://supabase.com).
2. In the dashboard open **Project Settings → API** and copy the **Project URL** and **anon public**
   key into `.env`:

   ```dotenv
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

3. Open the **SQL editor**, paste the contents of
   [`supabase/migrations/001_core_schema.sql`](supabase/migrations/001_core_schema.sql) and run it.
   The file is idempotent, so it can be re-run safely.
4. Run
   [`supabase/migrations/002_sources_upload_fields.sql`](supabase/migrations/002_sources_upload_fields.sql)
   the same way. It adds the upload columns to `sources` (`file_name`, `mime`, `size_bytes`,
   `record_count`, `error`), leaves RLS unchanged, and is also idempotent. Uploads fail with a
   migration hint until this has run.
5. Restart the dev server. `.env` is gitignored; only `.env.example` is committed.

Settings → **System check** reports whether the env is present, whether Supabase is reachable,
whether the database schema is reachable and whether the signed-in user has a workspace.

Email sign-up may require confirmation depending on your project's
**Authentication → Providers → Email** settings. When confirmation is enabled, the signup page asks
the user to check their inbox before signing in.

### Password reset (UI-1)

The forgot-password modal on `/login` calls Supabase `resetPasswordForEmail` with
`redirectTo` set to `${origin}/reset-password`. For the reset link to work you must add that URL
(and the production equivalent) to **Authentication → URL Configuration → Redirect URLs** in the
Supabase dashboard, e.g. `http://localhost:5173/reset-password`. `/reset-password` calls
`updateUser({ password })`, signs the user out, shows a success toast and redirects to `/login`.

GitHub sign-in is optional and disabled by default. Set `VITE_ENABLE_GITHUB_AUTH=true` in `.env`
to show the "Continue with GitHub" button; when enabled you must also configure the GitHub provider
under **Authentication → Providers** in Supabase.

## Data model

`001_core_schema.sql` creates nine enums and ten tables around the core idea
**claim → evidence → source → state → human review**:

| Table             | Purpose                                                       |
| ----------------- | ------------------------------------------------------------- |
| `workspaces`      | One workspace per owner in Phase 1 (`My Workspace` on signup) |
| `projects`        | A workspace's projects                                        |
| `sources`         | Uploads and GitHub sources attached to a project              |
| `records`         | Documents, meetings, issues, tasks, PRs and commits           |
| `claims`          | Statements with an evidence state                             |
| `evidence`        | Links a claim to a record with a stance and excerpt           |
| `findings`        | Continuity findings with a state and review status            |
| `finding_records` | The records a finding is based on (composite primary key)     |
| `reviews`         | Human decisions on findings                                   |
| `documents`       | Feature docs, handovers and agent context outputs             |

Every table has row level security enabled. `is_project_owner(project_id)` is a
`SECURITY DEFINER` helper with a fixed `search_path`; all project-scoped tables are reachable only
through it, so a signed-out visitor and a different signed-in user see nothing.

## Scripts

| Script                 | Purpose                             |
| ---------------------- | ----------------------------------- |
| `npm run dev`          | Start the Vite dev server           |
| `npm run build`        | Type-check and build for production |
| `npm run preview`      | Serve the production build locally  |
| `npm test`             | Run the Vitest suite                |
| `npm run lint`         | Run ESLint                          |
| `npm run format`       | Format with Prettier                |
| `npm run format:check` | Verify formatting                   |

## Routes

- Public: `/login`, `/signup`, `/reset-password`, `*` (404)
- Protected (inside the shell): `/`, `/projects`, `/projects/:projectId`, `/findings`, `/ask`,
  `/outputs`, `/settings`

`ProtectedRoute` redirects signed-out visitors to `/login` and returns them to the requested page
after sign-in.

## Features in this phase

- On first login a workspace named **My Workspace** is created once, guarded against
  double-creation (in-flight promise plus a unique index on `workspaces.owner_id`).
- **Projects** lists the workspace's projects as cards with description, record count and created
  date. Projects can be created from a modal and deleted through a confirmation modal.
- The **Topbar** carries a project switcher. The active project id is stored in `localStorage` and
  falls back to the newest project when it no longer exists.
- The **Dashboard** shows the active project's findings by evidence state (or a prompt to create the
  first project).
- **Project detail** has Overview, Records, Findings and Outputs tabs. Overview shows real counts of
  records, findings by state and documents; the other tabs are empty states until later phases.
- Loading, error and empty states use the shared `Spinner`, `Toast` and `EmptyState`.

Data access lives in `src/lib/api/` (one small file per table group), never inside components.

## Demo project and component gallery

- `sample-data/shopsphere/` holds the synthetic 11-record dataset, including the five planted
  scenarios listed in its README.
- **Load demo project** (Projects page and the Dashboard empty state) creates or reuses
  `ShopSphere (Demo)`, its `demo-seed` source and upserts all 11 records. Running it again updates
  the same rows instead of duplicating them. **Reset demo** (on the demo project's Overview)
  removes only the `demo-seed` source and its records.
- `src/lib/refs.ts` parses and normalises record references (`pr_5` → `PR-005`);
  `src/lib/demo/shopsphere.ts` mirrors the sample files and is kept in sync by tests.
- `src/components/nexum/` holds `RecordChip`, `LinkedText`, `RecordDrawer`, `EvidenceTrail`,
  `FindingCard`, `StateLegend` and `Timeline`. The Project Overview and Dashboard render the same
  overview data: record counts by type, the eight most recent records and knowledge health.
- `/dev/gallery` shows every component with local fixtures in development only. It is not linked
  from the app and the page is excluded from production builds.

## Ingestion

Open a project and use its **Records** tab.

- **Select files**: drag a multi-file selection onto the dropzone or use **Browse files**. Accepted
  formats are `.md`, `.markdown`, `.json` and `.csv`; each file may be up to 2 MB and a batch may
  contain up to 20 files. Unsupported or oversized files get their own error in the queue and never
  block the rest.
- **Preview** any queued file: markdown is rendered with GitHub-flavoured tables (no raw HTML), JSON
  becomes a collapsible tree with syntax errors and their position, and CSV shows the first 50 rows
  with the total. Each preview lists the detected record count by type and any warnings.
- **Two import paths**: **Import** processes files sequentially with a per-file status and the
  inline `RollingLoader`; **Dunk it** is the same logic wrapped in a compact basketball-shot stage.
  The file card arcs into the hoop, the net sways, `+N records` pops, and the next file loads onto
  the launch spot. A failed import bounces off the rim and the batch continues. **Skip animation**
  finishes the remaining files without animation, and `prefers-reduced-motion` replaces the arc
  with a fade.
- Every file creates (or reuses) a `sources` row, upserts its records in batches of 100 on
  `(project_id, ref_id)`, then finalises the source with its record count. Re-uploading the same
  file updates the existing records instead of duplicating them, and the preview shows how many
  refs already exist.
- Below the uploader, **Records** lists the project's records with type and text filters, 100-row
  pagination and a source column; clicking a row opens the drawer with the full body, metadata and
  source. **Sources** lists uploaded files with record counts and can delete a source together with
  its records (with confirmation).
- Parsing lives in `src/lib/ingest/` (`markdown.ts`, `json.ts`, `csv.ts`, `index.ts`) and is covered
  by Vitest tests that run against the sample files.

## Structure

```
src/
  components/
    layout/    AppShell, Sidebar, Topbar, AuthLayout, ProtectedRoute, ...
    ui/        Button, Card, Input, Textarea, Badge, Modal, Spinner,
               EmptyState, Toast, EvidenceBadge
  hooks/       useAuth, useProjects, useWorkspace, useSupabaseHealth, useToast,
               useProjectSources, useUploadQueue, usePrefersReducedMotion
  lib/         supabase client, providers/contexts, evidence metadata, format, utils
    api/       workspaces, projects, records, sources, ingest, findings, documents, health
    ingest/    parseFile plus markdown, JSON and CSV parsers with their tests
    nexum/     RecordChip, LinkedText, RecordDrawer, EvidenceTrail, FindingCard,
               StateLegend, Timeline, OverviewPanel, RecordTable, SourceList,
               UploadPanel, FilePreview, DunkStage, RollingLoader
  pages/       route-level pages (including the dev-only DevGallery)
  types/       database types (schema mirror) and shared UI types
sample-data/
  shopsphere/  synthetic demo dataset (markdown, CSV and JSON)
supabase/
  migrations/  001_core_schema.sql, 002_sources_upload_fields.sql
```

## Theme tokens

Defined as CSS variables in `src/index.css` and mapped in `tailwind.config.js`:

| Token             | Value     |
| ----------------- | --------- |
| `--bg`            | `#1B1C20` |
| `--surface`       | `#24252B` |
| `--surface-2`     | `#2C2D34` |
| `--border`        | `#383A43` |
| `--text`          | `#ECEAF0` |
| `--text-muted`    | `#9A98A6` |
| `--primary`       | `#8E7CA8` |
| `--primary-hover` | `#A18FBB` |
| `--accent`        | `#B49A67` |
| `--verified`      | `#6FA88A` |
| `--partial`       | `#C9A961` |
| `--conflicting`   | `#C47A7A` |
| `--unknown`       | `#8A8D99` |

Components use Tailwind classes such as `bg-surface`, `text-muted`, `border-border` and
`text-evidence-verified`; no hardcoded colors in components. Dark theme only.
