# Design

Warm-social visual system for MindMapSG. Register: product (see PRODUCT.md).
Mood: "1am hall supper — hawker-light warmth, everyone knows everyone."
The surface stays pure white; all warmth lives in the brand colors and the map itself.

## Color

OKLCH throughout. Tokens live in `src/index.css` (`:root` + Tailwind `@theme`).

| Role | Value | Use |
| --- | --- | --- |
| bg | `oklch(1 0 0)` | canvas + panels, pure white — never tinted |
| surface | `oklch(0.975 0.006 85)` | inputs, inset wells |
| ink | `oklch(0.28 0.03 60)` | body text, warm espresso (≥7:1 on bg) |
| muted | `oklch(0.5 0.025 60)` | secondary text (≥4.5:1 on bg) |
| line | `oklch(0.9 0.012 85)` | 1px borders everywhere |
| primary | `oklch(0.7 0.15 84)` | honey — hover states of primary actions |
| primary-strong | `oklch(0.63 0.15 80)` | filled buttons (white text), wordmark "SG", active accents |
| primary-soft | `oklch(0.95 0.035 91)` | hover fills, selected rows |
| accent | `oklch(0.42 0.11 320)` | deep plum — connection-mode only |

Relationship colors (edges + legend + hop chips, defined in `src/data/graph.js` `REL_TYPES`):
family rose `oklch(0.55 0.19 20)`, friend honey `oklch(0.66 0.15 70)`, hallmate plum `oklch(0.5 0.17 310)`, teammate teal `oklch(0.55 0.11 175)`, schoolmate blue `oklch(0.55 0.14 250)`, colleague green `oklch(0.54 0.13 145)`.
Attribute chip colors in `CATEGORIES` reuse the same hue vocabulary. Chip fills use `color-mix(in srgb, <color> 10%, white)` — never hex-alpha concatenation.
Color never carries meaning alone: every edge has a text label.

## Typography

One family: **Plus Jakarta Sans** (Google Fonts, variable 400–800), system-ui fallback.
- Wordmark / modal titles: 800
- Buttons, names, labels: 700
- Body/UI: 400–600
- Micro-labels (section headers): 10–11px, bold, uppercase, tracking-widest, muted
- Canvas text: initials 700, name labels 600 at 12.5px ink with a white halo stroke

## Components

- **Panel** (`.panel` in index.css): white bg, 1px `--line` border, 14px radius, `--shadow`. The only card style — no glassmorphism, no backdrop-blur, no dark surfaces.
- **Primary button**: filled `primary-strong`, white text, 700 weight, 12px radius.
- **Ghost button**: panel style, muted text → ink on hover.
- **Inputs/selects**: surface bg, line border, focus border → primary (accent in connection mode).
- **Chips**: pill, 10% color-mix fill, colored bold text, optional 35% color-mix border.

## Map (canvas, `src/graph/render.js`)

- Background: white + warm dot-grid (64 world-unit spacing) that pans/zooms with the world; fades out below zoom 0.5.
- People: saturated discs `hsl(hue 58% 54%)`, soft warm drop shadow, white top-light "sticker" shine, white 700 initials.
- Edges: 2px round-cap curves in relationship color; expanded-person edges at 0.8 alpha, ambient at 0.35; hover 3px/1.0; dimmed 0.08–0.15.
- Edge labels: white pill, 1.2px colored border, colored 600 11px text.
- Group hull: honey fill `oklch(0.842 0.165 91.3 / 0.14)` + honey stroke.
- Path: 5px colored stroke with animated ink dashes; non-path dims to 0.06.
- State rings: hover honey 3px; seed/expanded darker-hue 1.8px; picked/on-path ink 2.5px.

## Motion

State-only, 150–250ms. Node enter: 550ms ease-out-back grow from parent (the one signature moment). Camera glides at 0.18 lerp. Everything settles to complete stillness — nodes pin once the simulation ends. `prefers-reduced-motion`: rise-in disabled; keep camera/settle minimal.

## Voice

Casual, warm, second person ("Who you know, mapped", "They know someone else too"). Never corporate ("nodes", "entities") — always people, friends, lines.
