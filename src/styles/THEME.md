# NEXUM theme

Theme tokens live as CSS variables in `src/index.css` and are mapped in `tailwind.config.js`.
Components use the Tailwind names only; no component contains a raw hex value.

## Colour semantics

| Token              | Value                             | Use                                            |
| ------------------ | --------------------------------- | ---------------------------------------------- |
| `--bg`             | `#1b1c20`                         | Page and app background                        |
| `--surface`        | `#24252b`                         | Cards, panels, drawers                         |
| `--surface-2`      | `#2c2d34`                         | Nested surfaces, hover rows, inputs            |
| `--border`         | `#383a43`                         | All 1px separators                             |
| `--text`           | `#eceaf0`                         | Primary text                                   |
| `--text-muted`     | `#9a98a6`                         | Secondary text, metadata                       |
| `--primary`        | `#8e7ca8`                         | Actions, links, active states, focus, progress |
| `--primary-soft`   | `rgba(142,124,168,0.14)`          | Selected rows, glow washes                     |
| `--primary-border` | `rgba(142,124,168,0.35)`          | Highlighted borders                            |
| `--accent` (gold)  | `#b49a67`                         | Highlights only                                |
| `--gold-soft`      | `rgba(180,154,103,0.12)`          | Gold attention washes                          |
| `--gold-border`    | `rgba(180,154,103,0.35)`          | Gold emphasis borders                          |
| `--glow-primary`   | `0 0 40px rgba(142,124,168,0.25)` | Purple glow on elevated surfaces               |
| `--glow-gold`      | `0 0 28px rgba(180,154,103,0.25)` | Gold glow on a single highlighted object       |

### Rules

- **Purple = actions, links, active states, focus rings, progress.** Every primary button, active
  nav item, focus ring and progress indicator uses primary.
- **Gold = highlights only**: active indicator bars, attention counts, the selected object, key
  numbers and the wordmark accent. **Never use gold for a primary action button**, and keep gold
  under roughly 5% of any screen.
- **Charcoal layers create depth**: `bg` ← `surface` ← `surface-2`, separated by `border`. Do not
  introduce other background colours.

## Motion

- Keyframes live in `tailwind.config.js`: `fade-up`, `shimmer`, `pulse-soft`, `float`, plus the
  workflow/dunk/loader animations used elsewhere.
- `src/index.css` collapses animation and transition durations and stops iteration under
  `prefers-reduced-motion: reduce`. Canvas animation is replaced by a static gradient.
- Focus is a 2px primary ring with a 2px offset on `:focus-visible`.
