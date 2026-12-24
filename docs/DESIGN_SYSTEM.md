# Design system

Status: **accepted, 24 Dec 2026**. See it rendered in `docs/design/preview.html`. Contrast ratios and chart palettes below were computed, not judged by eye.

## Character

A quiet, well-run reception desk: warm, exact, unhurried. Luxury comes from proportion, alignment and restraint. Champagne is jewellery: small, rare, and always meaningful. If a screen looks plain, improve its spacing and hierarchy before adding decoration.

Rules:
1. One champagne moment per view: the selected item, the key figure's trend, today's marker.
2. Primary buttons are espresso, not gold.
3. Borders separate; shadows are for things that float (menus, dialogs).
4. No gradients. Motion only explains a change, 120 to 200 ms, off when the user asks for reduced motion.
5. Champagne `#C9A961` has 2.25:1 contrast on white: never use it for text, icons or control outlines on light surfaces. Use `accent-text`.

## Colour tokens

Components use token names, never hex values.

| Token | Light | Dark | Use |
|---|---|---|---|
| `canvas` | `#FBF8F2` | `#171310` | Page background |
| `surface` | `#FFFFFF` | `#211C18` | Cards, tables, inputs |
| `sunken` | `#F4EEE3` | `#120F0D` | Sidebar, table header, wells |
| `ink` | `#2B2420` | `#F4EDE3` | Main text (14.4:1 on canvas) |
| `ink-2` | `#5F554C` | `#C5B9AB` | Secondary text (6.9:1) |
| `ink-3` | `#756A5F` | `#9C9083` | Captions, placeholders (5.0:1) |
| `line` | `#E8DFD0` | `#362E28` | Decorative dividers only |
| `control` | `#94877A` | `#7D7166` | Input and checkbox outlines (3.3:1 or more) |
| `primary` | `#2B2420` | `#DDBF7C` | Primary button, with white / canvas text |
| `accent` | `#C9A961` | `#DDBF7C` | Champagne fills and markers |
| `accent-soft` | `#F3E9D2` | `#3A3020` | Selected row, active navigation |
| `accent-text` | `#7A5A1E` | `#DDBF7C` | Links, emphasis (6.0:1) |

| Status | Light text / fill | Dark text / fill |
|---|---|---|
| `good` | `#2F6B45` / `#E8F1E9` | `#8CC9A0` / `#1E3326` |
| `warning` | `#8A5300` / `#FBEFD9` | `#E9B768` / `#3A2B12` |
| `critical` | `#A32F25` / `#FBE9E5` | `#F09A8D` / `#43201B` |
| `info` | `#2B5C7E` / `#E6EFF5` | `#93C1E0` / `#1B2F3D` |

Status always has an icon or a word as well as a colour. All pairs are above 5:1. Light ships first; dark tokens are defined now so that components do not need rework.

## Charts

Series colours in fixed order, never recycled; a seventh category becomes "Other".

| | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Light | `#B08A3E` | `#0085A0` | `#B5523B` | `#5A63B0` | `#6E8B3A` | `#A34D83` |
| Dark | `#B8903F` | `#0A97A6` | `#CC6A50` | `#7C86D6` | `#7F9C48` | `#C068A0` |

Both sets pass for lightness, saturation, contrast with the surface and colour-blind separation of neighbours. One measure uses series 1 only. One axis per chart. Two or more series need a legend. Comparison periods are grey. Every chart has a tooltip and a table view. Text is never in a series colour.

## Type

| Role | Face | Size / line height |
|---|---|---|
| Page title | Marcellus 400 | 30 / 36 |
| Section title | Marcellus 400 | 21 / 28 |
| Card title | Hanken Grotesk 600 | 15 / 22 |
| Body | Hanken Grotesk 400 | 15 / 23 |
| Table, form | Hanken Grotesk 400 | 14 / 20 |
| Caption | Hanken Grotesk 500 | 13 / 18, the minimum |
| Key figure | Hanken Grotesk 600 | 30 / 34 |

Marcellus has the inscriptional feel of a boutique façade and is used only for page and section titles, never for figures, buttons or body. Both faces are open source and self-hosted. Numbers in table columns are tabular and right-aligned. Sentence case everywhere; no tracked capitals.

## Space and shape

Spacing steps: 4, 8, 12, 16, 24, 32, 48, 64. Page padding 32 on desktop, 16 on phones. Card padding 24. Radius: 6 controls, 10 cards, 14 dialogs, full for avatars and status pills. Row height 52, or 40 in the compact setting for reception desks. Shadow for floating layers only: `0 12px 32px -12px rgb(43 36 32 / .22)`.

## Layout

- Sidebar 248 px on `sunken`, collapsing to icons below 1100 px and to a bottom bar of four items plus "More" on phones.
- Top bar: branch switcher, search, notifications, account. The branch switcher is always visible, because acting on the wrong branch is the costliest mistake staff can make. It arrives in Phase 2 with the first screen that depends on a branch; until then it would change nothing.
- Lists open details in a side panel, so the list keeps its place. Full pages are for records with several tabs.
- The calendar and inbox use the full width; forms and settings are at most 720 px wide.

## Components

shadcn/ui restyled with these tokens. Phase 1: button, input, select, checkbox, switch, form field, table, pagination, dialog, side panel, menu, tabs, status pill, avatar, tooltip, toast, empty state, error state, skeleton, page header, branch switcher, permission matrix.

Buttons: primary (one per view), secondary (outline), quiet, destructive. Labels name the action ("Invite member"), and the same words are used in the confirmation.

## Every data view has five states

| State | Behaviour |
|---|---|
| Loading | Skeleton in the shape of the content after 200 ms |
| Empty | What belongs here and the one action that starts it |
| No results | Says which filters are active and offers to clear them |
| Error | What failed, what to do, reference ID. Nothing the user typed is lost |
| No permission | Says who can grant access. Navigation hides what a person can never use |

## Accessibility

WCAG 2.2 AA. Everything works by keyboard, including the calendar. Visible 2 px focus ring in `accent-text` with a 2 px gap. Touch targets 44 px on touch screens. Forms have real labels, and errors are linked to their field. Automated checks run in CI, and each phase ends with a manual keyboard and screen-reader pass.
