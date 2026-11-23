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
| `--border` | `rgba(255,255,255,0.07)` | Default hairlines |
| `--border-strong` | `rgba(255,255,255,0.12)` | Menus, inputs, emphasis |
| `--text` | `#ECEAF0` | Primary text |
| `--text-muted` | `#9A98A6` | Secondary text |
| `--text-faint` | `#6F6D7B` | Eyebrows, meta, placeholders |
| `--primary` | `#8E7CA8` | Every interactive and active element |
| `--primary-hover` | `#A18FBB` | Hover |
| `--primary-press` | `#7C6B96` | Pressed |
| `--primary-soft` | `rgba(142,124,168,0.14)` | Active fills, selection |
| `--primary-border` | `rgba(142,124,168,0.35)` | Focus and active borders |
| `--gold` | `#B49A67` | The highlight of the moment |

Evidence colours are reserved for evidence meaning and nothing else:

| State | Token | Wording |
| --- | --- | --- |
| Verified | `--verified` `#6FA88A` | Supported by consistent evidence |
| Partially verified | `--partial` `#C9A961` | Some evidence exists. Completion is unconfirmed |
| Conflicting | `--conflicting` `#C47A7A` | Sources disagree, or an older record is outdated |
| Unknown | `--unknown` `#8A8D99` | No evidence found. Absence is not proof |

Each state also exposes `-soft` (14%) and `-border` (35%) variants.

### Colour-role rules

- Purple is for anything a user can act on or that is currently active: buttons, links,
  focus, active nav, selected tabs, inputs.
- Gold is only for the highlight of the moment:
  - the active nav indicator,
  - attention counts (Open Conflicts, "Needs review", "Out of date"),
  - stale banners,
  - the selected-row marker in tables,
  - the "now" pulse,
  - the wordmark accent.
- Gold never appears on a primary button and must cover under ~5% of any screen.
- Evidence colours appear only on evidence badges, bars, dots and state text.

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
`cubic-bezier(0.2, 0.8, 0.2, 1)`. All transforms, loops and hover lifts are disabled
under `prefers-reduced-motion: reduce`.

## Component conventions

- `Button` variants: `primary`, `secondary`, `ghost`, `danger`, `attention`. The
  `attention` variant is the only gold button and is reserved for attention states.
- Icon-only buttons always carry an `aria-label`.
- Loading buttons keep their width: children stay mounted and fade out behind a spinner.
- Inputs are recessed (`--bg`) with a purple focus glow, helper text and error state.
- Tables use a sticky header, comfortable (44px) or compact (32px) density remembered in
  `localStorage`, and a 2px gold marker on the selected row.
- Empty states use inline line-art illustrations (currentColor with a single gold node).
