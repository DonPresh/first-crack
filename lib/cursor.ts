/**
 * The 3D canvas listens on the whole page, so several objects can ask for a
 * cursor at once (a hovered cherry inside a draggable exhibit, say). Each asks
 * under its own key and the strongest request wins.
 */

export type Cursor = "grabbing" | "pointer" | "grab";

const requests = new Map<string, Cursor>();
const PRIORITY: Cursor[] = ["grabbing", "pointer", "grab"];

export function setCursor(key: string, cursor: Cursor | null) {
  if (typeof document === "undefined") return;
  if (cursor) requests.set(key, cursor);
  else requests.delete(key);
  const wanted = [...requests.values()];
  document.body.style.cursor = PRIORITY.find((c) => wanted.includes(c)) ?? "";
}

export function clearCursors() {
  requests.clear();
  if (typeof document !== "undefined") document.body.style.cursor = "";
}
