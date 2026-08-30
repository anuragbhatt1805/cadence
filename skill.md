---
name: driverjs-style-ui
description: Use this skill when the user wants to build a UI/UX screen, landing page, or component in the visual style of driverjs.com (Driver.js) — a clean, developer-tool aesthetic with a warm off-white background, a single orange/amber accent, mono+sans type pairing, mascot/illustration hero, pill-shaped nav, dashed-border code panels, and compact stat/logo strips. Trigger this whenever the user references "driver.js style", "developer tool landing page", "docs-site landing page", asks for a minimal open-source-library homepage, or wants a hero + feature grid + code-snippet + social-proof layout typical of dev-tool marketing sites. Also applies to onboarding/product-tour UI (spotlight overlays, step popovers with progress dots) since that is the product driver.js itself markets.
---

# Driver.js-Style UI

Use this skill to build landing pages, docs-site homepages, and onboarding/tour UI components that match the visual language of [driverjs.com](https://driverjs.com/) — a lightweight, confident, open-source-developer-tool aesthetic. It is calm and utilitarian rather than flashy: light background, one warm accent color, generous whitespace, and content-first sections that read like a well-made README turned into a webpage.

This is a **reference design language**, not a literal clone target. Reuse the tokens and patterns below, but adapt copy, illustration, and specific content to whatever product the user is actually building.

## When to reach for this vs. `frontend-design`

Use `frontend-design` first for the general design-process guidance (brainstorming, restraint, avoiding templated defaults). This skill supplements it with a **specific, concrete token system and layout recipe** for the dev-tool/product-tour genre. If the user's brief clearly wants this genre (open-source library site, CLI tool homepage, SDK docs landing, onboarding/tour widget), skip re-deriving a palette from scratch — start from the tokens here and adapt.

## Design tokens

**Color palette** (light mode, the only mode this style uses):

| Token | Hex | Use |
|---|---|---|
| `--bg` | `#FAF9F7` | Page background — warm off-white, not pure white |
| `--bg-raised` | `#FFFFFF` | Cards, popovers, nav pill |
| `--ink` | `#1A1A1A` | Primary text, near-black not pure black |
| `--ink-muted` | `#6B6B6B` | Secondary text, subheads |
| `--border` | `#E8E4DD` | Hairline borders, dividers |
| `--accent` | `#F97316` | Primary accent — warm orange (buttons, links, highlight ring) |
| `--accent-hover` | `#EA580C` | Accent hover/active state |
| `--accent-soft` | `#FFF1E8` | Accent tint for badges/backgrounds |

Only one accent hue is used throughout — no secondary or tertiary brand colors. Everything else is grayscale/off-white. This restraint is the signature of the genre: it reads as confident and technical rather than "marketing."

**Typography:**
- Display/headline: a clean geometric or grotesk sans (e.g. Inter, Geist, or system-ui equivalent), tight tracking, weight 600–700
- Body: same sans family at weight 400, `--ink-muted` color, relaxed line-height (~1.6)
- Code/monospace: for code snippets, inline `<code>`, and small tag-like labels (e.g. JetBrains Mono, Geist Mono, or ui-monospace) — this genre always shows real code prominently
- Scale: hero H1 ~48–64px, section H2 ~28–36px, body ~16–18px, small/meta ~13–14px

**Shape & spacing:**
- Border radius: generous on containers — pill-shaped (`999px`) for nav bars and buttons, `12–16px` for cards and code panels
- Borders: thin (1px), `--border` color, often dashed for code/example panels specifically (a visual signature — `border: 1px dashed var(--border)`)
- Spacing: generous vertical rhythm between sections (80–120px desktop), tight internal card padding (16–24px)
- Shadows: minimal to none; rely on borders and whitespace for separation, not drop shadows

## Layout recipe

Build top to bottom in this order — it's the structure driver.js itself uses and is a proven pattern for dev-tool homepages:

1. **Pill nav bar** — logo/mascot + wordmark on the left, 1–2 text links (Docs, GitHub) on the right, floating pill shape with border, not full-width bar
2. **Hero** — short one-line product description (not a paragraph), a row of 3–4 small pill/badge tags naming key capabilities (e.g. "Product tour", "Feature hints"), a single primary CTA button in accent color, and an illustration/mascot to one side. Keep hero copy terse — one sentence, not marketing paragraphs
3. **Feature/trust strip** — a dense row or wrapped list of short capability tags (icon+label pairs), immediately under the hero, no cards needed — plain text tags separated by dots or spacing
4. **Logo strip** — grayscale/monochrome logos of companies or projects using it, small and unobtrusive, in a horizontal scroll or wrap
5. **Examples/interactive section** — a tab-like row of example names (click to switch), demonstrating the product live
6. **Use-cases grid** — 3-column grid of short heading + one-sentence description, no icons required, just typographic hierarchy
7. **Code snippet section** — the centerpiece for dev tools: a real, runnable code example in a dashed or bordered panel with syntax highlighting, often with tabs to switch between variants (e.g. "Product Tour" / "Single Highlight" / "Hints")
8. **Stats row** — 3 big numbers (downloads, stars, etc.) with small label underneath, plain text, no cards
9. **Framework compatibility strip** — row of framework logos (React, Vue, Angular, etc.) reinforcing broad compatibility
10. **License/pricing callout** — simple statement (e.g. "Free forever, MIT licensed") with bullet list, no pricing table needed if free
11. **Final CTA** — repeat the primary action + secondary link (e.g. "Get Started" / "Star on GitHub"), mascot illustration again for bookend symmetry
12. **Minimal footer** — one line: license/copyright + 2–3 links, no multi-column footer

## Onboarding/tour UI (the product itself)

If the user wants to build the *tour/spotlight UI component* (not just a landing page in this style), the pattern is:

- **Overlay**: full-viewport semi-transparent dark scrim (`rgba(0,0,0,0.5–0.7)`) with a cutout/spotlight around the target element (via `box-shadow` trick or SVG mask), the target element itself stays fully lit and un-dimmed
- **Popover**: small white card (`--bg-raised`), rounded `12px`, positioned adjacent to the spotlighted element with a small triangular pointer/arrow, containing: bold short title, 1–2 sentence description in `--ink-muted`, a progress indicator (dots or "2 of 4" text), and Next/Previous/Close controls using the accent color for the primary action
- **Motion**: subtle scale/fade transition between steps (150–250ms), the spotlight cutout should animate smoothly to the next target rather than jump-cutting
- Keep popover copy extremely short — one line title, one short sentence body. This is instructional micro-copy, not marketing copy.

## Building it

1. Read `/mnt/skills/public/frontend-design/SKILL.md` for general execution quality (responsiveness, focus states, restraint) — this skill's tokens slot into that process rather than replacing it.
2. Confirm the actual product/subject with the user if unclear — reuse the *structure and tokens* above, but write real copy and pick a real illustration concept for their product, don't reuse driver.js's fox mascot or copy verbatim.
3. For code-heavy sections, use the user's actual product API/usage in the snippet, formatted as real, correct, runnable code.
4. Implement as a single HTML artifact (or React, per user preference) — see `frontend-design` skill for artifact mechanics and CSS variable conventions.
5. Self-critique against the checklist: single accent color maintained? generous whitespace? code shown prominently? nav/buttons pill-shaped? dashed border used at least once for an example/code panel? copy terse throughout (no marketing paragraphs)?