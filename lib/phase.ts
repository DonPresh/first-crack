/**
 * The page's phases, in order:
 * the loader, the sealed bag at the gate, the bag tearing open, beans spilling,
 * the one bean flying at the camera, the pour-over ritual, and the museum.
 */
export const PHASES = ["loading", "gate", "opening", "spilling", "falling", "ritual", "entered"] as const;
export type Phase = (typeof PHASES)[number];
export const isPhase = (v: string | null): v is Phase => !!v && (PHASES as readonly string[]).includes(v);
