"use client";

import { useEffect, useRef, useState } from "react";

const FACTS = [
  "First crack is the pop a bean makes near 196°C, when steam splits it open. The roast is now drinkable.",
  "Coffee beans are seeds. Each red cherry usually holds two, flat sides pressed together.",
  "About 70 beans go into one cup. A single tree gives roughly a pound of roasted coffee a year.",
  "Legend says a goat herder in Ethiopia noticed his goats dancing after eating coffee cherries.",
  "Light roasts carry slightly more caffeine than dark ones. Roasting burns a little off.",
  "Fresh coffee blooms when hot water hits it: that puff is CO₂ escaping the grounds.",
];

/** Counts for at least this long, easing out. */
const MIN_MS = 3200;

/**
 * A big 000–100% counter on deep wine. It holds at 90% until the web fonts are
 * ready, then slides up and away and calls `onDone`.
 */
export default function Loader({ onDone }: { onDone: () => void }) {
  const [percent, setPercent] = useState(0);
  const [leaving, setLeaving] = useState(false);
  // Pick the fact after mount so the server render and the first client render agree.
  const [fact, setFact] = useState(0);
  useEffect(() => setFact(Math.floor(Math.random() * FACTS.length)), []);

  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    let fontsReady = false;
    document.fonts?.ready.then(() => (fontsReady = true));

    const start = performance.now();
    let frame = 0;
    let slideTimer = 0;
    let doneTimer = 0;

    const tick = () => {
      const eased = 1 - Math.pow(1 - Math.min(1, (performance.now() - start) / MIN_MS), 3);
      const p = fontsReady ? eased : Math.min(eased, 0.9);
      setPercent(Math.round(p * 100));
      if (p < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        slideTimer = window.setTimeout(() => setLeaving(true), 300);
        doneTimer = window.setTimeout(() => onDoneRef.current(), 1450);
      }
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(slideTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div className={"loader grain" + (leaving ? " is-out" : "")} aria-live="polite" aria-label={`Loading ${percent}%`}>
      <div className="loader__count title">
        {String(percent).padStart(3, "0")}
        <span>%</span>
      </div>
      <p className="loader__fact mono">
        <span>FUN FACT</span>
        {FACTS[fact]}
      </p>
    </div>
  );
}
