# NEXUM design foundations

Premium dark developer tool. Calm, dense where it should be, generous where it should
breathe. Charcoal layers build depth; dusty purple is the only interactive colour; gold
is the highlight of the moment and never decoration.

`src/styles/tokens.css` is the single source of truth. Tailwind maps every colour,
radius, elevation, z-index and motion value from it (`tailwind.config.js`). Components
must use the mapped utilities, never a hex value.

## Colour

| Token | Value | Role |
| --- | --- | --- |
| `--bg` | `#1B1C20` | App canvas |
| `--surface` | `#24252B` | Cards, panels |
| `--surface-2` | `#2C2D34` | Raised rows, subtle fills |
| `--surface-3` | `#33353D` | Menus, popovers, toasts |
| `--border` | `rgba(255,255,255,0.07)` | Default hairlines, card edges |
| `--border-strong` | `rgba(255,255,255,0.12)` | Menu and popover edges |
| `--border-field` | `#7B7B87` | Form controls — the only boundary of a recessed field |
| `--text` | `#ECEAF0` | Primary text |
| `--text-muted` | `#A3A1AD` | Secondary text |
| `--text-faint` | `#9795A1` | Eyebrows, meta, placeholders |
| `--primary` | `#A090B8` | Every interactive and active element |
| `--primary-hover` | `#B1A2C8` | Hover |
| `--primary-press` | `#8E7CA8` | Pressed |
| `--primary-soft` | `rgba(160,144,184,0.14)` | Glows, halos, selection, focus halo |
| `--primary-fill` | `rgba(54,44,70,0.7)` | Tinted active fills that carry text (nav, tabs, chips, selected rows) |
| `--primary-border` | `rgba(160,144,184,0.5)` | Focus and active borders |
| `--gold` | `#B49A67` | Brand accent: eyebrows, hairlines, icon tiles, markers |
| `--gold-bright` | `#D4B878` | Glints, tab end-caps, the pulsing hero node |
| `--gold-gradient` | `#D9C08A → #B49A67 55% → #8F7A4F` | Rules, hairlines, dividers |
| `--gold-glow` | `0 0 32px rgba(212,184,120,0.22)` | The featured attention tile |

Evidence colours are reserved for evidence meaning and nothing else:

| State | Token | Wording |
| --- | --- | --- |
| Verified | `--verified` `#6FA88A` | Supported by consistent evidence |
| Partially verified | `--partial` `#D1925A` (amber-copper) | Some evidence exists. Completion is unconfirmed |
| Conflicting | `--conflicting` `#D18C8C` | Sources disagree, or an older record is outdated |
| Unknown | `--unknown` `#969AA6` | No evidence found. Absence is not proof |

Each state also exposes a `-soft` fill and a `-border` variant. Soft fills are
*tinted dark* (`rgba` of a dark hue at 60–70%), not light washes: on a dark canvas a
lighter tint raises the background luminance under the label and drops the label's
contrast. Tinted dark keeps the hue readable while the label stays at AA.

### Contrast audit

`npm run check:contrast` (`scripts/contrast-check.ts`) reads `src/styles/tokens.css`,
composites every soft colour over each surface exactly as the browser does and asserts
WCAG AA: **4.5:1** for normal text, **3:1** for large text, focus rings and form-field
boundaries. Pairs actually used by the UI are enumerated in the script, so a token can
only regress by failing a pair the product really renders.

What UI-4c changed, and why (all minimal, all measured):

| Token | Before | After | Reason |
| --- | --- | --- | --- |
| `--text-muted` | `#9A98A6` | `#A3A1AD` | 4.32:1 on `--surface-3` (menus, toasts) → 4.81:1 |
| `--text-faint` | `#6F6D7B` | `#9795A1` | 3.00:1 on cards → 5.19:1. Faint is only placed on `--bg` and `--surface`; the two places it sat on `--surface-3` (the workspace menu eyebrow and the Select empty option) now use muted |
| `--primary` | `#8E7CA8` | `#A090B8` | 4.12:1 as link/label text on cards → 5.22:1; the primary *fill* now carries canvas-coloured labels at 5.82:1 |
| `--primary-hover` | `#A18FBB` | `#B1A2C8` | stays lighter than the new base; label 7.19:1 |
| `--primary-press` | `#7C6B96` | `#8E7CA8` | label on pressed fill was 3.57:1 → 4.54:1 |
| `--primary-fill` (new) | — (fills used the 14% wash) | `rgba(54,44,70,0.7)` | a text-bearing wash of `#8E7CA8` left the active-nav label at 4.19:1 on cards; the tinted dark fill gives 4.54:1 on raised rows and 4.70:1 on the sidebar. `--primary-soft` stays a light wash for glows, halos and `::selection`, which carry no text of their own |
| `--conflicting` | `#C47A7A` | `#D18C8C` | 4.19:1 on raised rows → 5.12:1 |
| `--unknown` | `#8A8D99` | `#969AA6` | 4.15:1 on raised rows → 4.88:1 |
| `--gold`, `--partial`, `--verified` | unchanged | unchanged | already ≥5.06:1 on every surface and ≥4.72:1 on their own soft fills |
| `--border-field` | — (used `--border`) | `#7B7B87` | a recessed input's border is its only boundary: 1.35:1 → 4.07:1 on the canvas, 3.28:1 on raised cards. Decorative card hairlines keep `--border` |

Soft fills were darkened rather than the labels being pushed to near-white, so the
state colours keep their hues and the hierarchy between muted and faint text survives.

Rules that keep the audit green:

- Faint text never sits on `--surface-3`.
- Soft fills (`primary`, `gold`, evidence) appear on the canvas, cards and raised rows,
  never on `--surface-3`.
- Form controls use `border-border-field`; other borders are decorative hairlines.

### Gold audit

`npm run check:gold` (`scripts/gold-audit.ts`) lists every gold reference by file and
fails when gold is on a primary-action line, inside a visible label longer than three
words, or in an error/danger/conflicting context. Gold labels that survive are short:
eyebrows, badges, markers and icon tiles.

### Gold budget (UI-7a)

Gold is decoration now, capped at roughly **10% of a screen**. Purple remains the only
interactive colour. Allowed uses:

- **PageHeader**: gold eyebrow and a 32×2px gold-gradient rule under the title.
- **StatCards / summary tiles**: gold-soft icon tiles with a gold icon and a 1px
gold-gradient hairline on the top edge (40% opacity). The attention tile (Open
Conflicts, Open questions) gets the stronger gold border and `--gold-glow`.
- **Selected filters/chips**: a gold border ring around the active state.
- **Tabs**: the sliding underline stays purple, with a small gold end-cap dot.
- **Cards**: the top hairline brightens on hover.
- **Progress bars**: purple-to-gold gradient fill (review progress, health ratios).
The four-state `SegmentedBar` keeps evidence colours only.
- **Section dividers**: a centred gold-gradient hairline that fades at both ends.
- **SectionHeader**: a small gold diamond bullet before the eyebrow.
- **Modals and drawers**: a gold hairline on the top edge.
- **Primary buttons**: purple, with a 600ms diagonal gold glint on hover (disabled
under reduced motion).
- The active nav marker, badges, the wordmark accent and the logo node as before.

Never: gold body text, gold large fills (soft tints maximum 12%), gold for errors or
danger, gold behind long text, or gold on disabled controls.

### Colour-role rules

- Purple is for anything a user can act on or that is currently active: buttons, links,
  focus, active nav, selected tabs, inputs.
- Gold is decoration and attention only. Attention objects remain: the active nav
  marker, attention counts, "Needs review", "Out of date", the selected-row marker,
  the "now" pulse and the wordmark accent. Stale banners keep a gold border and soft
  fill but their sentences use `--text`.
- Gold never appears on a primary button fill.
- Evidence colours appear only on evidence badges, bars, dots and state text. Every
  state has an icon so colour is never the only cue: verified = check, partial =
  half-filled circle, conflicting = alert triangle, unknown = question mark.

## Radius

`--radius-sm` 8px (inputs, chips), `--radius-md` 12px (buttons), `--radius-lg` 16px
(cards, modals), `--radius-xl` 20px (large surfaces).

## Spacing

4px grid. Tailwind's default numeric scale already maps 1 unit to 4px; the named
`--space-*` tokens record the same steps for non-Tailwind CSS.

## Elevation

- `e1`: cards and recessed rows — inset top highlight plus a soft 1px shadow.
- `e2`: menus, popovers, toasts.
- `e3`: modals and drawers.

## Z-index

`sticky` 20, `sidebar` 30, `dropdown` 40, `drawer` 50, `modal` 60, `palette` 70,
`toast` 80. Never write an ad-hoc z-index.

## Type

- UI: Inter variable. Refs, counts and code: JetBrains Mono.
- Display 40/44, h1 28/34, h2 20/28, h3 16/24, body 14/22, small 12.5/18.
- Eyebrow: 11px uppercase, 0.14em tracking, `--text-faint`.
- Every number uses `tabular-nums`.

## Motion

Fast 120ms, base 180ms, slow 280ms, slower 480ms; easing
`cubic-bezier(0.2, 0.8, 0.2, 1)` (`--ease-nexum`). Shared-layout moves (tab underline,
sidebar gold indicator) and every overlay entrance use the spring token
`--ease-spring` `cubic-bezier(0.18, 1.02, 0.26, 1)` at `--motion-spring` 420ms — the CSS
form of stiffness 420 / damping 34. Only `transform` and `opacity` are animated.

| Behaviour | Implementation |
| --- | --- |
| Lists stagger in | `.motion-stagger` + `style={staggerStyle(index)}` (`src/lib/motion.ts`): 40ms steps, capped at 8 (`--stagger-step`, `--stagger-max`) |
| Stat numbers count up | `useCountUp` — 600ms eased, once per value, never on re-render |
| Sparklines draw in | `.sparkline-draw` (600ms `stroke-dashoffset`) |
| Bars grow | `.motion-grow` on `Progress` fill and `SegmentedBar` segments (scaleX) |
| Tab underline / sidebar indicator | measured offset + `transition-[left,width]`/`transition-[top]` with `--ease-spring` |
| Drawers, menus, modals, toasts | `animate-drawer-in-*`, `animate-pop-in`, `animate-modal-in`, `animate-toast-in` (spring) |
| Buttons press | `active:scale-[0.98]`; cards lift 1px on hover (`.motion-lift`) |
| Skeletons | `.motion-crossfade` between the reserved-height skeleton and the content — no layout shift |
| Review verdicts | `.motion-pulse` on the card for 640ms after accept/correct/reject; rejected cards collapse with `.motion-collapse` (300ms) before leaving the filtered list |
| Outputs | the "Out of date" chip fades in with `animate-fade-up` |

Under `prefers-reduced-motion: reduce` a global rule zeroes every animation and
transition duration and disables hover lifts, so all of the above become instant
opacity/state changes. `GlyphField` renders nothing at all.

## Ambience

`GlyphField` (`src/components/brand/GlyphField.tsx`) draws the ambient canvases, loaded
lazily through `AmbientField`. Variants and placement:

| Variant | Where | Character |
| --- | --- | --- |
| `hero` | One 200px band behind the header on Overview, Projects, Knowledge Base, Findings, Decisions, Outputs | ~28 glyphs, connecting nodes, a gold node pulsing every 6s; Rich adds a short gold thread |
| `empty` | EmptyState bodies on pages without a hero band | Sparse glyphs, no canvas on hero routes (one canvas per page) |
| `map` | Dot grid behind the interactive Knowledge Map | Faint grid, gold intersection dots, static |
| `ambient` | Overview only, in the Rich setting | ~18 slow glyphs at 4% opacity, no lines |

The CSS-only `.aurora` glow (purple + gold-soft radial gradients, 6% opacity) is the
cheap fallback on hero routes' empty states, the Overview hero strip and the login
panel edge.

Settings → Appearance → Ambience stores `nexum.ambience`: **Off** (no canvases),
**Subtle** (default: hero and empty), **Rich** (adds the fixed ambient layer and gold
threads). Reduce motion follows the system setting and is shown there.

Performance and safety: devicePixelRatio capped at 2; hero and ambient capped at 30fps;
the loop pauses when the tab is hidden or the element leaves the viewport; below 768px
and under `prefers-reduced-motion` a single static frame is drawn (never animated); the
canvas code is a separate chunk; observers, rAF loops and listeners are torn down on
unmount. Text never sits on a glyph layer brighter than 12% gold / 14% primary, verified
by `check:contrast`.

## Accessibility

- Focus is always visible (`:focus-visible` 2px `--primary`, 2px offset); inside forms the
  focus ring is also the field's active boundary.
- Overlays register in a global stack (`src/lib/overlayStack.ts`). `Escape` closes only
  the topmost overlay, and closing a menu, popover, modal or drawer returns focus to the
  element that opened it.
- Landmarks per shell: `nav` (sidebar), `main` (content); active navigation is exposed
  with `aria-current="page"`, active tabs with `aria-selected`.
- Keyboard paths: login (tab order + visible focus), sidebar, workspace switcher
  (arrows + Enter + Escape), profile menu, command palette (⌘K, arrows, Enter, Escape),
  modals and drawers (Escape, focus trap, focus restore), tabs (arrow keys), tables
  (row focus, Enter to open), review shortcuts (`a` accept, `e` edit, `r` reject, `s`
  supersede, `j`/`k` move).
- One `h1` per page (`PageHeader`, project header, auth panel); headings descend h1 →
  h2 → h3 → h4 with no skipped level.
- Forced colours (`forced-colors: active`): decorative canvases and shadows are dropped, borders
  on interactive elements and table cells use `CanvasText`, focus uses `Highlight`.
- Layout is rem/flex based and holds at 200% zoom (no fixed pixel heights on text rows).

## Performance

- No new dependencies for UI-4c: motion is CSS keyframes plus three small hooks
  (`useCountUp`, `useOverlayLayer`, `usePrefersReducedMotion`).
- The canvas is lazy-loaded (`AmbientField` → dynamic import) and is absent from the
  pages that do not use it.
- Observers, rAF loops, timers and listeners are created per mount and removed on
  unmount; nothing accumulates across route changes.

## Engagement

- **Cursor spotlight**: interactive `Card`s update `--spot-x`/`--spot-y` from a
  pointermove and show a soft gold-soft radial gradient. Hover-capable devices only.
- **Activity bar**: a 2px purple-to-gold sweep at the top of the shell during analysis,
  uploads, decision detection and document generation (`src/lib/activity.ts`).
- **Sparkles**: 12 gold particles for 600ms after all findings are reviewed, a document
  is approved, or analysis completes with nothing pending. Reduced motion skips it.
- Count-ups run once per mount; stagger entrances use the same tokens.

## Component inventory

| Area | Components |
| --- | --- |
| Primitives | `Button`, `Input`, `Textarea`, `Select`, `Checkbox`, `Switch`, `Card`, `Badge`, `Chip`, `Tabs`, `Tooltip`, `Divider`, `Skeleton`, `Spinner` |
| Overlays | `Modal`, `Drawer`, `Toast`, `CommandPalette`, `ProfileMenu`, `WorkspaceSwitcher`, `ProjectHeader` menu |
| Data | `DataTable`, `StatCard`, `Progress`, `SegmentedBar`, `Timeline`, `StateLegend` |
| Evidence | `FindingCard`, `EvidenceTrail`, `SourceList`, `RecordChip`, `RecordTable`, `RecordDrawer`, `EvidenceBadge` |
| Review | `ReviewQueue`, `ReviewProgress`, `ReviewFlow`, `DecisionCard` |
| Feedback | `EmptyState`, `ErrorState`, `InlineAlert`, illustrations |
| Brand | `GlyphField`, `AmbientField`, `BrandPanel`, `Wordmark` |
| Layout | `AppShell`, `PageContainer`, `PageGrid`, `RightRail`, `Sidebar`, `Topbar` |
| Overview | `OverviewStats`, `HealthCard`, `ReviewQueueCard`, `DecisionsCard`, `OutputsCard`, `WorkloadCard`, `AttentionFeed`, `ActivityHeatmap`, `MapPreview` |
| Inbox | `InboxBell`, `InboxPanel` |

## Component conventions

- `Button` variants: `primary`, `secondary`, `ghost`, `danger`, `attention`. The
  `attention` variant is the only gold button and is reserved for attention states.
- Icon-only buttons always carry an `aria-label`.
- Loading buttons keep their width: children stay mounted and fade out behind a spinner.
- Inputs are recessed (`--bg`) with a purple focus glow, helper text and error state.
- Tables use a sticky header, comfortable (44px) or compact (32px) density remembered in
  `localStorage`, and a 2px gold marker on the selected row.
- Empty states use inline line-art illustrations (currentColor with a single gold node).

## Decisions

- Decision chips: "Decided" neutral, "Open" gold-soft. Status: Candidate purple-soft,
  Accepted verified green, Rejected and Superseded muted. "Weak signal" muted. Strength
  and implementation chips follow the same tone map.
- Gold attention rule: gold is used ONLY for the open-decisions attention tile on the
  Overview and Decisions pages and existing attention objects (attention counts, "Needs
  review", "Out of date", stale banners, selected-row marker, "now" pulse, wordmark
  accent). It never appears as a generic highlight. Under ~5% of any screen.
- Rationale is human-written only; NEXUM never infers a rationale.
- Titles and excerpts are verbatim record text. Nothing claims deployment.

## Layout grid and rail

- `PageContainer` (`src/components/layout/PageLayout.tsx`) caps page content at 1440px;
the app shell supplies responsive padding (`16` / `24` / `32px`).
- `PageGrid` is 12 columns from 1280px up: main `8`, `RightRail` `4`. Below 1280px the
rail stacks under the main column; nothing scrolls horizontally at 360, 768, 1280 or
1920px.
- The command center, the project Overview tab, Findings, Decisions and Outputs use the
container. Only pages with genuinely secondary information use a rail; long tables and
the map stay full width.

## Overview ratios

Defined once in `src/lib/overview/ratios.ts`; every card shows a muted dash (`—`) and an
empty track when the denominator is zero.

| Ratio | Numerator | Denominator |
| --- | --- | --- |
| Link coverage | records with at least one link, counted with the shared `buildEdges` builder | records with a ref ID |
| Review progress | open findings whose review status is not `pending` | all open (non-resolved) findings |
| Verified share | open findings in the `verified` state | all open (non-resolved) findings |

- Activity heatmap: 12 Monday-start weeks (UTC). Records are bucketed by `occurred_at`;
reviews by the finding's `updated_at` and decisions by `last_detected_at` when available.
Records without a date are excluded and counted separately. Empty weeks use the muted
track, non-zero weeks use the primary fill at four intensities, and every cell exposes a
tooltip with "Week of …: N events".
- Workload by owner: open issues, tasks and pull requests only. Terminal statuses
(`done`, `closed`, `merged`, `cancelled`, `resolved`, …) are excluded; missing owners
bucket as "Unassigned"; ties sort by name; the top five show, with "N more owners".
- Outputs show a gold "Out of date" chip when a document was generated before the latest
record change. Status chips are neutral Draft and verified Approved.

## Inbox rules

- `deriveInbox` (`src/lib/inbox/derive.ts`) produces one item per project and kind from
facts loaded for the 10 most recently active projects: failed analysis run, pending
reviews (with the conflicting count), stale analysis, findings needing re-review, out of
date outputs, decision candidates and open decisions.
- The bell badge counts unseen items only and is gold; at zero it is hidden. Items group
by project. "Mark as seen" and "Mark all as seen" store the item fingerprint in
`localStorage` under `nexum.inboxSeen:<userId>`; corrupt or unavailable storage is treated
as empty.
- A fingerprint includes the underlying count and, for stale states, the record and run
hashes. When either changes the item reappears. Seen items stay visible in the panel
(muted, labelled Seen) but do not count toward the badge.
- The panel is 360px, `e2` elevation, focus-trapped, closes on Escape (topmost overlay
only) or a backdrop click, and announces its unread count with `role="status"`. Empty
state: "You're all caught up." The Overview "Needs your attention" feed reuses the same
derivation, capped at six items.

## Knowledge map legend

- Node colour is the record type: document muted, meeting primary, issue conflicting,
task partial, PR verified, commit faint.
- A ring shows the worst non-resolved finding state for the record (conflicting →
unknown → partial → verified).
- Edges are undirected links from the shared builder; dashed edges were declared with
`blocked_by`. The project Overview preview is static (no pan, zoom or animation); its
"Open map" button opens the interactive Map tab.

## Scrolling

One scroll model, one lock implementation.

- **The document is the primary scroller.** `AppShell` is `min-h-[100dvh]` and `main`
grows with its content: it has no `overflow` and no fixed height, so the window
scrollbar scrolls every page. `main[data-scroll-root]` carries `tabindex="-1"` so Space,
PageDown, End and the arrow keys keep scrolling after a click on the canvas. `html` sets
`scroll-padding-top: 5rem` so anchor jumps clear the 64px sticky topbar.
- **Local scrollers only.** The sidebar's middle section scrolls independently between a
fixed 64px header and a fixed footer; the inbox list, table wrappers, code blocks, the
document reader and an open drawer's body scroll inside their own box. No page wrapper
(PageContainer, PageGrid, RightRail, hero, cards) clips content: decorative `overflow:
hidden` is allowed only on a rounded card that contains no scrollable content.
- **Flex and grid sizing.** Every `min-h-screen`/`100vh` in the shell became `100dvh`, and
flex or grid children that contain a scroller carry `min-height: 0` and `min-width: 0`, so
no container can grow past its parent and hide content.
- **One scroll lock.** `src/lib/scrollLock.ts` plus `useScrollLock(open, label)`
(`src/hooks/useScrollLock.ts`) is the only code allowed to write `overflow` on `html` or
`body`. The first lock snapshots both elements' inline `overflow`, `position` and the
body's `padding-right`, hides the viewport overflow and pads the body by the measured
scrollbar width. The last release restores those exact values. Locks are reference
counted, releasing twice is safe, the count never goes negative, every lock is released on
unmount, and `AppShell` calls `resetScrollLocksIfOrphaned()` on each route change so an
overlay closed by navigation, Back or an error cannot leave the page locked. Never assign
`document.body.style.overflow` anywhere else.
- **Decorations never capture input.** Grain, glow, aurora, glyph canvases (drift, hero,
empty, map, ambient), the activity bar, sparkles and toasts are `pointer-events: none`;
none listens for wheel or touch; closed drawers are unmounted, and the closed mobile
sidebar is `inert` with `pointer-events: none`.
- **The map does not swallow the wheel.** `shouldZoomOnWheel` (`src/lib/map/wheel.ts`)
zooms only when Ctrl/Cmd is held, the map has focus, or the user clicked the map
(interaction mode, released with Escape). Every other wheel event falls through to the
page. Hovering shows "Hold Ctrl or Cmd and scroll to zoom"; touch panning starts only
after the map is activated (`touch-action: pan-y` until then).
- **Diagnostics.** In development, `window.__nexumScroll()` prints the lock count and
owners, the computed overflow and position of `html` and `body`, every scrollable element,
the element at the viewport centre and every fixed layer with its pointer-events value.
