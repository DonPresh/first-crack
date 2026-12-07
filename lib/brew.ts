/** Rooms 02 and 03: the bags in the collection and the drinks at the brew bar. */

import { BURGUNDY, MINT, PAPER, WINE } from "./colors";

// ---------------------------------------------------------------- liquids

export const LIQUID = {
  espresso: "#3a1b0e",
  crema: "#b37a45",
  americano: "#5a2e17",
  water: "#c9b49a",
  milk: "#efe1cc",
  foam: "#fbf6ee",
} as const;

export type Liquid = keyof typeof LIQUID;

/** One band in a glass, bottom up: a liquid and its height as a share of the glass. */
export type Layer = [Liquid, number];

// ---------------------------------------------------------------- drinks

export type Step = "load" | "grind" | "tamp" | "water" | "pull" | "steam" | "mug";
type Foam = "thick" | "silky" | "light";

export type Drink = {
  id: string;
  name: string;
  /** Three-letter label under the cup on the dial. */
  short: string;
  /** Recipe line shown on hover. */
  note: string;
  /** Grams of ground coffee; the shot yields twice this. */
  dose: 9 | 18;
  /** Americano: hot water goes in the cup before the shot. */
  water?: boolean;
  milk?: { ml: number; foam: Foam };
  /** The finished drink, bottom layer first. */
  final: Layer[];
};

export const DRINKS: Drink[] = [
  { id: "espresso", name: "Espresso", short: "ESP", note: "9g in · 18g out · 28s", dose: 9, final: [["espresso", 0.2], ["crema", 0.05]] },
  { id: "double", name: "Double Espresso", short: "DBL", note: "18g in · 36g out · 28s", dose: 18, final: [["espresso", 0.32], ["crema", 0.06]] },
  { id: "americano", name: "Americano", short: "AME", note: "Double shot over 150ml hot water", dose: 18, water: true, final: [["americano", 0.7], ["crema", 0.04]] },
  { id: "cappuccino", name: "Cappuccino", short: "CAP", note: "Double · steamed milk · thick foam", dose: 18, milk: { ml: 120, foam: "thick" }, final: [["espresso", 0.24], ["milk", 0.3], ["foam", 0.3]] },
  { id: "latte", name: "Latte", short: "LAT", note: "Double · lots of milk · thin foam", dose: 18, milk: { ml: 200, foam: "silky" }, final: [["espresso", 0.2], ["milk", 0.56], ["foam", 0.1]] },
  { id: "flatwhite", name: "Flat White", short: "FW", note: "Double · velvety microfoam", dose: 18, milk: { ml: 110, foam: "silky" }, final: [["espresso", 0.26], ["milk", 0.44], ["foam", 0.05]] },
  { id: "macchiato", name: "Macchiato", short: "MAC", note: "Espresso · a spoon of foam", dose: 9, milk: { ml: 60, foam: "light" }, final: [["espresso", 0.22], ["foam", 0.09]] },
  { id: "cortado", name: "Cortado", short: "COR", note: "Double · equal warm milk", dose: 18, milk: { ml: 60, foam: "silky" }, final: [["espresso", 0.3], ["milk", 0.3], ["foam", 0.04]] },
];

/** The steps a drink goes through, in order. */
export const stepsFor = (drink: Drink): Step[] => [
  "load",
  "grind",
  "tamp",
  ...(drink.water ? (["water"] as const) : []),
  "pull",
  ...(drink.milk ? (["steam"] as const) : []),
  "mug",
];

/** Short names for "Step 3 of 6 · Next: …". */
export const STEP_LABEL: Record<Step, string> = {
  load: "LOAD BEANS",
  grind: "GRIND",
  tamp: "TAMP",
  water: "HOT WATER",
  pull: "PULL THE SHOT",
  steam: "STEAM MILK",
  mug: "POUR INTO A MUG",
};

const FOAM_TIP: Record<Foam, string> = {
  thick: "Keep the tip near the surface longer for a thick, airy foam.",
  silky: "Stretch briefly, then sink the wand for glossy microfoam.",
  light: "Just a little air: you only need a spoonful of foam.",
};

/** The barista's note for each step of a drink. */
export function guideFor(drink: Drink, step: Step): string {
  switch (step) {
    case "grind":
      return `Weigh ${drink.dose}g of beans and grind fine, close to table salt. Grind right before you brew; ground coffee goes stale in minutes.`;
    case "tamp":
      return "Level the grounds in the basket, then press straight down with firm, even pressure. A flat puck means an even shot.";
    case "water":
      return "Pour about 150ml of hot water (around 90°C) into the cup first. Pulling the shot on top keeps the crema.";
    case "pull":
      return `Aim for about ${drink.dose * 2}g of espresso from ${drink.dose}g of coffee in 25–30 seconds. Too fast tastes sour, too slow tastes bitter.`;
    case "steam":
      return drink.milk ? `Steam ${drink.milk.ml}ml of cold milk to 55–65°C. ${FOAM_TIP[drink.milk.foam]}` : "";
    default:
      return "";
  }
}

// ---------------------------------------------------------------- verdicts

export function shotVerdict(seconds: number) {
  if (seconds < 20) return "Fast and thin. Under-extracted, so it’ll taste sour. Grind finer next time.";
  if (seconds < 24) return "A touch quick. Bright, but it works.";
  if (seconds <= 32) return "Right in the window. Sweet, syrupy, balanced. Barista behaviour.";
  if (seconds <= 38) return "A little long. It’s heading towards bitter.";
  return "Over-extracted. Bitter and dry. Let go a little sooner.";
}

export function milkVerdict(celsius: number) {
  if (celsius < 50) return "Too cool. The milk hasn’t turned sweet yet.";
  if (celsius < 55) return "Warm, almost there.";
  if (celsius <= 65) return "Perfect. Glossy, sweet milk.";
  if (celsius <= 70) return "Hot, just past its sweetest.";
  return "Scalded. The sweetness is gone. Ease off sooner.";
}

// ---------------------------------------------------------------- the collection

export type Origin = {
  id: string;
  no: string;
  name: string;
  /** Short name printed on the bag, "PLACE · COUNTRY". */
  short: string;
  notes: string;
  process: "Natural" | "Washed";
  altitude: string;
  /** 1 (light) to 5 (dark). */
  roast: number;
  story: string;
  /** Bag body, wordmark, label and plinth colours. */
  bag: string;
  ink: string;
  label: string;
  tile: string;
};

export const ORIGINS: Origin[] = [
  {
    id: "guji",
    no: "001",
    name: "Guji, Ethiopia",
    short: "GUJI · ETHIOPIA",
    notes: "Blueberry · jasmine · cacao",
    process: "Natural",
    altitude: "1,950–2,200 M",
    roast: 2,
    story: "Dried whole in the cherry on raised beds. The fruit soaks in, so it tastes like blueberries before it tastes like coffee.",
    bag: MINT,
    ink: BURGUNDY,
    label: PAPER,
    tile: "#DCEDE0",
  },
  {
    id: "huila",
    no: "002",
    name: "Huila, Colombia",
    short: "HUILA · COLOMBIA",
    notes: "Caramel · red apple · cocoa",
    process: "Washed",
    altitude: "1,500–1,900 M",
    roast: 3,
    story: "Small family farms in the Andes, washed clean of fruit before drying. Sweet, round, easy to love.",
    bag: "#F2D67A",
    ink: WINE,
    label: PAPER,
    tile: "#F8EAB8",
  },
  {
    id: "huehue",
    no: "003",
    name: "Huehuetenango, Guatemala",
    short: "HUEHUE · GUATEMALA",
    notes: "Milk chocolate · orange · almond",
    process: "Washed",
    altitude: "1,500–2,000 M",
    roast: 3,
    story: "Grown high in the Cuchumatanes, where dry winds keep frost away. Chocolatey with a bright orange edge.",
    bag: BURGUNDY,
    ink: MINT,
    label: "#EDB8B8",
    tile: "#E6C3C6",
  },
  {
    id: "kirinyaga",
    no: "004",
    name: "Kirinyaga, Kenya",
    short: "KIRINYAGA · KENYA",
    notes: "Blackcurrant · grapefruit · cane sugar",
    process: "Washed",
    altitude: "1,600–1,800 M",
    roast: 2,
    story: "Red volcanic soil on the slopes of Mount Kenya. Juicy and loud, the one that wakes you up.",
    bag: "#93B7DD",
    ink: WINE,
    label: PAPER,
    tile: "#D3E2F1",
  },
  {
    id: "cerrado",
    no: "005",
    name: "Cerrado Mineiro, Brazil",
    short: "CERRADO · BRAZIL",
    notes: "Peanut · dark chocolate · brown sugar",
    process: "Natural",
    altitude: "900–1,250 M",
    roast: 4,
    story: "Wide, sunny plateaus and a long dry season. Low acidity, big body, made for milk.",
    bag: "#1E1A1B",
    ink: "#F2D67A",
    label: PAPER,
    tile: "#D8D2CC",
  },
  {
    id: "mambilla",
    no: "006",
    name: "Mambilla Plateau, Nigeria",
    short: "MAMBILLA · NIGERIA",
    notes: "Cocoa · plum · brown sugar",
    process: "Natural",
    altitude: "1,500–1,800 M",
    roast: 3,
    story: "Arabica from the cool highlands of Taraba State, close to home. Gentle fruit, cocoa finish.",
    bag: "#EDB8B8",
    ink: BURGUNDY,
    label: PAPER,
    tile: "#F5DADA",
  },
];

export const originById = (id: string) => ORIGINS.find((o) => o.id === id)!;

/** "Guji, Ethiopia" → "Guji" */
export const placeName = (origin: Origin) => origin.name.split(",")[0];

// ---------------------------------------------------------------- mugs

export type MugColor = { id: string; color: string; ink: string };

export const MUGS: MugColor[] = [
  { id: "mint", color: MINT, ink: WINE },
  { id: "burgundy", color: BURGUNDY, ink: PAPER },
  { id: "butter", color: "#F2D67A", ink: WINE },
  { id: "blush", color: "#EDB8B8", ink: WINE },
  { id: "sky", color: "#93B7DD", ink: WINE },
  { id: "cream", color: PAPER, ink: BURGUNDY },
  { id: "ink", color: "#1E1A1B", ink: MINT },
];
