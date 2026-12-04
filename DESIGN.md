> **Current palette and type (supersedes the yellow/black station-sign colours below).**
> One dark theme. Midnight Navy `#131a2c` ground (~45%), Espresso `#3b2a22` surfaces and footer (~20%),
> Warm Porcelain `#f4eee7` text and light plates (~15%), Mauve `#b48fa8` for actions (~12%),
> Smoky Blue `#7389ab` for focus rings, progress and small labels (~8%). Font: Manrope (400 to 800),
> sentence case, tight tracking on headings; Anek Telugu/Devanagari only for those scripts.
> Legacy token names (`sign`, `asphalt`, `stone`, `kerb`) are mapped onto this palette in `app/globals.css`.

---
name: CampusLift
description: Station signage meets roadside milestones. Book a seat like reading a nameboard.
colors:
  sign: "#f7c600"
  sign-deep: "#d9a900"
  asphalt: "#141413"
  asphalt-2: "#2a2a28"
  concrete: "#ecebe6"
  stone: "#fafaf7"
  kerb: "#d6d5ce"
  ink-muted: "#565652"
  route-1: "#f7c600"
  route-2: "#1b5fd1"
  route-3: "#138a4b"
  go: "#138a4b"
  wait: "#a35f00"
  stop: "#c8281e"
  board: "#0e0e0d"
  led: "#ffb000"
typography:
  display:
    fontFamily: "Anek Latin, system-ui, sans-serif"
    fontSize: "clamp(2.75rem, 5.4vw, 4.4rem)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.01em"
  sign:
    fontFamily: "Anek Latin, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "0.01em"
  body:
    fontFamily: "Anek Latin, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  nameboard-te:
    fontFamily: "Anek Telugu, Anek Latin, sans-serif"
    fontWeight: 600
  nameboard-hi:
    fontFamily: "Anek Devanagari, Anek Latin, sans-serif"
    fontWeight: 600
rounded:
  plate: "6px"
  flap: "3px"
  stone-top: "2.4rem"
spacing:
  gutter-mobile: "16px"
  gutter: "32px"
  section: "96px"
components:
  button-primary:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.asphalt}"
    typography: "{typography.sign}"
    rounded: "{rounded.plate}"
    height: "48px"
    padding: "0 20px"
  button-secondary:
    backgroundColor: "{colors.asphalt}"
    textColor: "{colors.stone}"
    rounded: "{rounded.plate}"
    height: "48px"
  button-outline:
    backgroundColor: "{colors.stone}"
    textColor: "{colors.asphalt}"
    rounded: "{rounded.plate}"
    height: "48px"
  nameboard:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.asphalt}"
    rounded: "{rounded.plate}"
  milestone:
    backgroundColor: "{colors.stone}"
    textColor: "{colors.asphalt}"
    rounded: "{rounded.stone-top}"
  split-flap:
    backgroundColor: "{colors.board}"
    textColor: "{colors.led}"
    rounded: "{rounded.flap}"
---

# CampusLift design system

## Overview
Two Indian roadside objects carry the whole interface. **Station signage** (yellow enamel nameboards, Telugu over Hindi over English, amber departures boards, enamel notice plates) carries type, headings, the booking ticket and status. **Milestone stones** (white stone, coloured dome, place and distance) carry routes and pickup pins on the real map. The ground is sunlit concrete because the product is used at the roadside in daylight.

Mode: Persuade on the landing page. The single authored motion moment is on the map: three real roads draw in, the rider picks one, the stones drop onto it. Everything else is press and hover feedback.

## Colors
- **Sign yellow** is the plate colour: primary buttons, nameboards, the ticket, the riders section. It always carries asphalt lettering (13.6:1).
- **Asphalt** is lettering, 2–3px plate borders and the departures section.
- **Concrete** is the page ground. **Stone** is raised plates and milestones.
- **Route colours** (yellow, signal blue, green) only mark roads on the map and their swatches in lists.
- **Go / wait / stop** are for status and always come with a word and an icon.
- **Board black + LED amber** belong only to departures and lifecycle flaps.
- MapLibre paint cannot read CSS variables, so `ROUTE_HEX` in `data/geo/index.ts` mirrors the route tokens. Keep them in sync.

## Typography
Anek Latin at 75% width, bold, uppercase for every heading, label, ETA and fare (`.sign`). Use `.figures` for tabular numbers on times and fares. Body text is Anek Latin regular in sentence case. Nameboards add Anek Telugu and Anek Devanagari lines; these are `aria-hidden` and the English line names the place.

## Layout
- Desktop hero: a text column (≤34rem) next to a full-bleed map, split by a 3px asphalt rule. The demo panel floats on the map at the top right, and the map's fit padding reserves 450px for it.
- Phone hero: headline and search first, then the map with the panel as a sheet below it.
- Sections alternate grounds (concrete, asphalt, concrete plate, yellow, concrete) instead of using card grids.
- Content max width is 72rem, with a 16px gutter on phones and 32px from `sm`.

## Elevation & Depth
Depth is physical, not glassy. Plates use a hard 3px offset in asphalt (`shadow-[0_3px_0_asphalt]`) that grows to 5px on hover and shrinks to 1px on press. `--shadow-plate` adds a soft drop under large plates, and `--shadow-sheet` sits under the phone sheet. No blur and no translucency.

## Shapes
Enamel plates have 6px corners and 2–3px asphalt borders. Milestones have a 2.4rem domed top and a square base. Flaps have 3px corners. No pills.

## Components
- **Button** (`components/ui/button.tsx`): a yellow, black, or stone plate with sign lettering, 48px tall. It lifts 2px on hover and presses to scale 0.98 with a 1px drop.
- **Nameboard** (`components/station/nameboard.tsx`): sm, md and lg sizes, with optional posts.
- **Milestone** (`components/station/milestone.tsx`): a map pin and list marker whose dome follows the route colour. It rises when active.
- **SplitFlap** (`components/station/split-flap.tsx`): an amber LED cell. A new value flips down from the hinge in 280ms with the strong ease-out.
- **RouteDemo** (`components/hero/route-demo.tsx`): MapLibre with OpenFreeMap positron tiles, OSRM geometry and anime.js draw and drop. The rider picks a road (tap a line or a list row), then each stop lands with a tap ripple. Tapping the chosen road snaps a new stop to it, up to six, at least 900 m apart. It autoplays once, and any tap takes over.
- **FrameScrub** (`components/hero/frame-scrub.tsx`): an Apple-style canvas image sequence scrubbed by scroll, for the Higgsfield shots. Frames come from `scripts/make-frames.sh` and are configured in `data/media.ts`.
- **Ticket**: a yellow plate with side notches and a dashed tear line, showing pickup, times, sample rider and fare.

## Motion
- Easing: `--ease-out-strong` cubic-bezier(0.23,1,0.32,1) for UI, and `--ease-in-out-strong` for on-screen movement. Never ease-in.
- Route draw: 1.5s with a 220ms stagger. Stone drop: 520ms outBack(1.3) with a 110ms stagger. Panel steps: 200ms opacity plus 8px.
- Reduced motion: routes appear whole, stones appear in place, flaps swap without rotation. Nothing is hidden.

## Do's and Don'ts
- Do label every sample figure, rider or board as a sample.
- Do keep one action per block. The yellow plate is the action.
- Do use real places from the route data. Don't invent stops.
- Don't add eyebrow labels, numbered step badges, gradients, glass or fade-in-on-scroll sections.
- Don't use route colours for decoration away from the map.
- Don't claim CampusLift provides transport. The footer disclaimer stays.
