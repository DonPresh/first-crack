/**
 * Room 01 · The journey. Six stops from cherry to cup, plus the scroll state
 * the DOM track writes every frame and the 3D scene reads every frame.
 */

export type Stop = {
  no: string;
  title: string;
  body: string;
  /** Small catalogue line under the title. */
  plate: string;
  /** Mono line above the number. */
  meta: string;
  /** Page colour behind the 3D scene for this stop. */
  bg: string;
  /** Text colour on top of `bg`. */
  fg: string;
  accent: string;
};

export const STOPS: Stop[] = [
  {
    no: "01",
    title: "The cherry.",
    body: "Every bean starts as a seed. Usually two of them, flat sides pressed together, inside a red coffee cherry on a hillside in Guji.",
    plate: "COFFEA ARABICA · FRUIT, TWO SEEDS · GUJI, ETHIOPIA",
    meta: "ALT. 1,950–2,200 M",
    bg: "#6E1F2F",
    fg: "#F6EFE4",
    accent: "#BCDDC4",
  },
  {
    no: "02",
    title: "The picking.",
    body: "Only the ripest cherries are picked, by hand, a few at a time. The rest are left another week to blush.",
    plate: "HAND-PICKED CHERRIES · WOVEN BASKET · OCTOBER TO JANUARY",
    meta: "HARVEST · OCT–JAN",
    bg: "#BCDDC4",
    fg: "#2A0A12",
    accent: "#6E1F2F",
  },
  {
    no: "03",
    title: "The process.",
    body: "Natural process: the whole cherry dries around its seed. The fruit soaks in, which is where the blueberry comes from.",
    plate: "CROSS-SECTION · SKIN, PULP, MUCILAGE, PARCHMENT, SILVERSKIN",
    meta: "NATURAL",
    bg: "#F6EFE4",
    fg: "#2A0A12",
    accent: "#6E1F2F",
  },
  {
    no: "04",
    title: "The drying.",
    body: "Weeks on raised beds under the sun, turned by hand, until the seed goes from soft green to pale gold.",
    plate: "CHERRIES ON A RAISED BED · SUN · 24 DAYS",
    meta: "RAISED BEDS · 3–4 WEEKS",
    bg: "#E9C46A",
    fg: "#2A0A12",
    accent: "#6E1F2F",
  },
  {
    no: "05",
    title: "The roast.",
    body: "Heat climbs. The last water inside the bean turns to steam, pressure builds, and somewhere around 196°C it pops. First crack.",
    plate: "ROASTED SEED · HEAT, STEAM, PRESSURE · 196°C",
    meta: "≈196°C",
    bg: "#2A0A12",
    fg: "#F6EFE4",
    accent: "#BCDDC4",
  },
  {
    no: "06",
    title: "The cup.",
    body: "A year on the tree, weeks in the sun, twelve minutes in the roaster. All of it ends up here, in a few quiet minutes of your morning. Your turn to brew it.",
    plate: "CERAMIC MUG · COFFEE · ONE MORNING",
    meta: "NEXT · THE BREW BAR",
    bg: "#BCDDC4",
    fg: "#2A0A12",
    accent: "#6E1F2F",
  },
];

/** Index of the roast stop, where the hero bean comes back. */
export const ROAST_STOP = 4;

/** Museum sections that sit below the journey, in page order. */
export type Section = "" | "collection" | "brew" | "booth" | "outro";

/**
 * Shared, mutable scroll state. The museum writes it once per animation frame;
 * the WebGL scene and the smoke canvas read it in their own frame loops.
 * It is a plain object on purpose: going through React state would re-render
 * the whole page sixty times a second.
 */
export const journey = {
  /** 0 at stop 01, 1 at stop 06. */
  progress: 0,
  /** True while the journey frame is on screen. */
  active: false,
  /** True once the visitor has scrolled past the journey into a room below. */
  brew: false,
  section: "" as Section,
  /** Per-stop scene progress, 0 to 1: how far its hold has been scrolled. */
  local: [] as number[],
  /** Hero scroll, in screen heights (0 to 1.5). The hero bean rises with it. */
  heroY: 0,
  /** Current page colour, crossfaded between panels. */
  bg: "#2A0A12",
  /** Cherries dropped in the basket at stop 02 (indexes into the branch). */
  picked: [] as number[],
  /** Layers peeled off at stop 03. */
  peeled: 0,
};
