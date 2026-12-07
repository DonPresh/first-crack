/**
 * The page talks across its two render trees (DOM and the WebGL canvas) with a
 * handful of window events. They are typed here so both sides agree.
 */

/** A museum target: the hero, a journey stop or a room. */
export type Target = "hero" | `stop-${number}` | "collection" | "brew" | "booth" | "outro";

type EventMap = {
  /** Scroll the museum to a target. */
  "fc-goto": Target;
  /** Move the journey one stop forward (1) or back (-1). */
  "fc-step": 1 | -1;
  /** Stop 02: number of ripe cherries in the basket. */
  "fc-picked": number;
  /** Stop 02: an unripe cherry was tapped (its index). */
  "fc-nope": number;
  /** Stop 03: number of layers peeled off. */
  "fc-peel": number;
  /** The hero bean was tapped. */
  "fc-poke": void;
};

export type FcEvent = keyof EventMap;

export function emit<K extends FcEvent>(name: K, ...[detail]: EventMap[K] extends void ? [] : [EventMap[K]]) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

/** Subscribe to a page event. Returns the unsubscribe function, ready for a `useEffect` cleanup. */
export function on<K extends FcEvent>(name: K, handler: (detail: EventMap[K]) => void) {
  const listener = (e: Event) => handler((e as CustomEvent<EventMap[K]>).detail);
  window.addEventListener(name, listener);
  return () => window.removeEventListener(name, listener);
}

export const goTo = (target: Target) => emit("fc-goto", target);
