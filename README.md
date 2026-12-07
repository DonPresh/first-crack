# First Crack · A Museum of the Bean

An interactive coffee experience: open a bag of beans, brew a pour-over, then
walk a scroll-driven museum from cherry to cup, pick beans, pull a shot at the
brew bar and take a photobooth strip.

This is a readable rebuild of the compiled static export. It renders and
behaves like the original: same copy, colours, timings and thresholds.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # static export to out/
npm run typecheck
```

Add `?phase=gate|ritual|entered` to the URL to jump straight to a phase.

## How it fits together

The page moves through phases (`lib/phase.ts`):
`loading → gate → opening → spilling → falling → ritual → entered`.

| Where | What |
| --- | --- |
| `app/page.tsx` | Phase state, sounds per phase, the circular wipe between scenes |
| `app/layout.tsx` | Fonts, metadata, stylesheets |
| `components/three/Experience.tsx` | The fixed WebGL layer: lights, intro timelines, background colour, the hero bean's choreography |
| `components/three/Bag3D.tsx` | The sealed bag (morph-target pouch, canvas label) |
| `components/three/BeanSpill.tsx` | Physics beans poured from the bag (Rapier) |
| `components/three/HeroBean.tsx`, `bean.ts` | The procedural bean geometry and material |
| `components/three/Exhibits.tsx` | 3D exhibits on plinths for the journey stops |
| `components/Loader.tsx`, `Gate.tsx`, `Ritual.tsx` | Loader, gate card, pour-over ritual |
| `components/Museum.tsx` | Nav, hero, the sticky horizontal journey, HUD, rooms, outro |
| `components/JourneyStops.tsx`, `Scenes.tsx` | Journey panels and their SVG overlays |
| `components/Collection.tsx`, `BrewBar.tsx`, `Photobooth.tsx` | The three rooms |
| `components/Smoke.tsx` | Canvas smoke haze at the roast stop |
| `lib/journey.ts` | Stops, plus the shared mutable scroll state read by the 3D scene and the smoke |
| `lib/events.ts` | Typed window events between the DOM and the canvas (`fc-goto`, `fc-step`, `fc-picked`, `fc-nope`, `fc-peel`, `fc-poke`) |
| `lib/sound.ts` | All audio, synthesised with Web Audio (no files) |
| `lib/brew.ts` | Drinks, steps, origins, mugs |
| `lib/cursor.ts` | Cursor requests from several 3D objects at once |
| `styles/*.css` | One stylesheet per area, imported in cascade order |

In the original requirements doc's code map, `Museum.tsx` is the component called `Hero.tsx`.

The canvas takes pointer events from `document.body` (`eventPrefix="client"`), so
the DOM overlays never block taps on 3D objects.
