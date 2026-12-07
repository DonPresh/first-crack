"use client";

import { useEffect, useRef, useState } from "react";
import { on } from "@/lib/events";
import { journey } from "@/lib/journey";
import { smoothstep } from "@/lib/math";
import { playFirstCrack } from "@/lib/sound";

/**
 * The flat SVG layer over each journey exhibit: labels, hints, the sun and the
 * thermometer. The 3D objects themselves are in components/three/Exhibits.tsx.
 * Each scene gets `t`, 0 to 1, how far its stop's hold has been scrolled.
 */

type SceneProps = { t: number };

/** One-line hint under the exhibit. */
function Hint({ children, opacity = 0.6, y = 492 }: { children: React.ReactNode; opacity?: number; y?: number }) {
  return (
    <text x="250" y={y} textAnchor="middle" className="mono-svg" opacity={opacity}>
      {children}
    </text>
  );
}

function CherryScene({ t }: SceneProps) {
  return (
    <svg viewBox="0 0 500 500" className="scene">
      <g className="mono-svg" opacity={smoothstep(t, 0.7, 1)}>
        <text x="250" y="70" textAnchor="middle">
          TWO SEEDS · FLAT SIDES TOUCHING
        </text>
      </g>
      <Hint>TAP TO OPEN · DRAG TO TURN IT</Hint>
    </svg>
  );
}

function PickingScene({ t }: SceneProps) {
  const [picked, setPicked] = useState(() => journey.picked.length);
  const [nope, setNope] = useState(false);

  useEffect(() => {
    let timer = 0;
    const offPicked = on("fc-picked", setPicked);
    const offNope = on("fc-nope", () => {
      setNope(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setNope(false), 1100);
    });
    return () => {
      offPicked();
      offNope();
      clearTimeout(timer);
    };
  }, []);

  return (
    <svg viewBox="0 0 500 500" className="scene" style={{ opacity: smoothstep(t, 0, 0.4) }}>
      <Hint opacity={1}>
        {nope ? "NOT YET · GIVE IT ANOTHER WEEK" : picked >= 5 ? "EVERY RIPE CHERRY PICKED ✓" : `TAP THE RED ONES · ${picked} / 5`}
      </Hint>
    </svg>
  );
}

export const LAYERS = ["SKIN", "FRUIT PULP", "MUCILAGE · THE STICKY SWEET BIT", "PARCHMENT", "SILVERSKIN"];

/** Scroll progress at which layer `i` of the cross-section has peeled. Shared with the 3D exhibit. */
export const peelProgress = (t: number, i: number) => smoothstep(t, 0.12 + i * 0.13, 0.28 + i * 0.13);

function ProcessScene({ t }: SceneProps) {
  const [peeled, setPeeled] = useState(() => journey.peeled);
  useEffect(() => on("fc-peel", setPeeled), []);

  // The outermost layer still on: not peeled by scroll and not tapped off.
  const next = LAYERS.findIndex((_, i) => peelProgress(t, i) < 0.5 && i >= peeled);
  return (
    <svg viewBox="0 0 500 500" className="scene">
      <Hint opacity={1}>{next === -1 ? "THE SEED · TAP TO DRESS IT AGAIN" : `TAP TO PEEL · ${LAYERS[next]}`}</Hint>
    </svg>
  );
}

function DryingScene({ t }: SceneProps) {
  const day = 1 + Math.round(t * 23);
  const moisture = Math.round(60 - t * 49);
  const sun = Math.PI * (1 - t);
  return (
    <svg viewBox="0 0 500 500" className="scene">
      <path d="M50 170 A200 130 0 0 1 450 170" stroke="currentColor" strokeOpacity="0.25" strokeDasharray="4 8" fill="none" strokeWidth="2" />
      <g transform={`translate(${250 + Math.cos(sun) * 200} ${170 - Math.sin(sun) * 130})`}>
        <circle r="24" fill="#fff6d2" />
        <circle r="40" fill="#fff6d2" opacity="0.3" className="sun-glow" />
      </g>
      <g className="mono-svg">
        <text x="30" y="40">
          DAY {String(day).padStart(2, "0")}
        </text>
        <text x="470" y="40" textAnchor="end">
          MOISTURE {moisture}%
        </text>
        <Hint>DRAG ACROSS THE BED TO TURN THEM</Hint>
      </g>
    </svg>
  );
}

const CRACK_AT = 196;
/** Thermometer: 20°C at the bottom, 210°C at the top, 320 units tall. */
const tempY = (celsius: number) => 320 - ((celsius - 20) / 190) * 320;

function RoastScene({ t }: SceneProps) {
  const temp = Math.round(20 + t * 190);
  const cracked = temp >= CRACK_AT;

  // Every time the heat crosses 196°C (scrolling down), the beans crack again.
  const [cracks, setCracks] = useState(0);
  const wasCracked = useRef(false);
  useEffect(() => {
    if (cracked && !wasCracked.current) {
      setCracks((n) => n + 1);
      playFirstCrack();
    }
    wasCracked.current = cracked;
  }, [cracked]);

  // Tapping the bean throws chaff too.
  const [pokes, setPokes] = useState(0);
  useEffect(() => on("fc-poke", () => setPokes((n) => n + 1)), []);

  return (
    <svg viewBox="0 0 500 500" className="scene scene--roast">
      <g transform="translate(40 80)">
        <rect x="0" y="0" width="16" height="320" rx="8" fill="rgba(255,255,255,0.15)" />
        <rect x="0" y={320 - t * 320} width="16" height={t * 320} rx="8" fill={cracked ? "#BCDDC4" : "#ff8a5c"} />
        <line x1="-6" x2="22" y1={tempY(CRACK_AT)} y2={tempY(CRACK_AT)} stroke="#BCDDC4" strokeWidth="2" />
        <text x="30" y={tempY(CRACK_AT) + 5} className="mono-svg">
          196°
        </text>
        <text x="-4" y="350" className="mono-svg big-svg">
          {temp}°C
        </text>
      </g>
      <Hint y={470} opacity={1}>
        {temp < 150 ? "DRYING · GREEN TO YELLOW" : temp < CRACK_AT ? "BROWNING · SUGARS CARAMELISE" : "FIRST CRACK"}
      </Hint>
      <Hint>TAP THE BEAN TO SHAKE THE DRUM</Hint>
      {(cracked || pokes > 0) && (
        // A new key restarts the burst animation.
        <g key={`${cracks}-${pokes}`} className="crack-burst">
          {Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * Math.PI * 2;
            return (
              <ellipse
                key={i}
                className="chaff"
                cx={300 + Math.cos(a) * 30}
                cy={250 + Math.sin(a) * 30}
                rx="6"
                ry="3"
                fill="#d9b98a"
                style={{ "--dx": `${Math.cos(a) * 140}px`, "--dy": `${Math.sin(a) * 140}px` } as React.CSSProperties}
              />
            );
          })}
        </g>
      )}
    </svg>
  );
}

function CupScene({ t }: SceneProps) {
  return (
    <svg viewBox="0 0 500 500" className="scene">
      <g className="mono-svg" style={{ opacity: smoothstep(t, 0.8, 1) }}>
        <text x="250" y="470" textAnchor="middle">
          ≈70 BEANS IN ONE CUP · ≈1 LB OF COFFEE PER TREE A YEAR
        </text>
      </g>
      <g className="mono-svg" style={{ opacity: 0.6 }}>
        <text x="250" y="492" textAnchor="middle">
          TAP THE MUG TO DROP A BEAN · DRAG TO TURN IT
        </text>
      </g>
    </svg>
  );
}

/** One overlay per stop, in stop order. */
export const SCENES = [CherryScene, PickingScene, ProcessScene, DryingScene, RoastScene, CupScene];
