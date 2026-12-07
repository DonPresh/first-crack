"use client";

import { useEffect, useRef, useState } from "react";
import { formatClock } from "@/lib/math";
import { playBeanLand, playBubble, playDing, setLoop, setTrickleLevel, stopLoops, unlockAudio } from "@/lib/sound";

/**
 * Part 1 · The morning ritual. A pour-over brewed by holding anywhere on the
 * screen: grind, bloom, wait, pour in circles, draw down, done.
 */

type Stage = "land" | "grind" | "bloom" | "wait" | "pour" | "drawdown" | "done";

/** The five numbered chips along the bottom. `land` and `wait` borrow their neighbours' chips. */
const CHIPS: Stage[] = ["grind", "bloom", "pour", "drawdown", "done"];

const COPY: Record<Stage, { kicker: string; title: string; body: string; hold?: string }> = {
  land: {
    kicker: "THE MORNING RITUAL",
    title: "Your bean landed.",
    body: "Right in the dripper. Let’s make the first cup of the day.",
  },
  grind: {
    kicker: "01 · GRIND",
    title: "Fifteen grams.",
    body: "Medium-fine, like sea salt. Grind right before you brew.",
    hold: "HOLD TO GRIND",
  },
  bloom: {
    kicker: "02 · BLOOM",
    title: "Let it breathe.",
    body: "Pour just enough to wet the grounds, about 45g. Fresh coffee puffs up as it lets go of CO₂.",
    hold: "HOLD TO POUR",
  },
  wait: {
    kicker: "02 · BLOOM",
    title: "Thirty seconds.",
    body: "Watch it rise and bubble. Patience is an ingredient.",
  },
  pour: {
    kicker: "03 · POUR",
    title: "Slow circles.",
    body: "Hold and move in small circles, centre out. Stop at 250g.",
    hold: "HOLD & CIRCLE",
  },
  drawdown: {
    kicker: "04 · DRAWDOWN",
    title: "Now we wait.",
    body: "The water finds its way through the bed. Three minutes, give or take.",
  },
  done: {
    kicker: "05 · YOUR CUP",
    title: "The first crack of the day.",
    body: "15g of coffee, 250g of water. 1 : 16.7. Your mug is waiting for you inside the museum.",
  },
};

/** Where the mug, dripper and stream meet in the drawing's coordinates. */
const CX = 500;
const BLOOM_G = 45;
const TOTAL_G = 250;
const FULL = 0.86;

export default function Ritual({ onEnter }: { onEnter: () => void }) {
  const [stage, setStage] = useState<Stage>("land");
  const [holding, setHolding] = useState(false);
  const [, rerender] = useState(0);

  /** Everything that changes every frame lives here, not in React state. */
  const brew = useRef({
    land: 0, // 0..1, the bean dropping into the dripper
    grind: 0, // 0..1
    water: 0, // grams poured
    bloomT: 0, // seconds into the bloom wait
    fill: 0, // 0..FULL, coffee in the mug
    clock: 0, // brew timer, seconds (runs fast)
    kx: 0, // kettle x offset
    circling: 0, // 0..1, how much the pointer has been circling
  });
  const artRef = useRef<SVGSVGElement>(null);
  const lastAngle = useRef<number | null>(null);

  const stageRef = useRef(stage);
  stageRef.current = stage;
  const holdingRef = useRef(holding);
  holdingRef.current = holding;

  useEffect(() => {
    let frame = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const b = brew.current;
      const s = stageRef.current;
      const held = holdingRef.current;

      if (s === "land") {
        b.land = Math.min(1, b.land + dt / 1.3);
        if (b.land >= 1) {
          playBeanLand();
          setStage("grind");
        }
      }
      if (s === "grind" && held) {
        b.grind = Math.min(1, b.grind + dt / 2);
        if (b.grind >= 1) {
          setHolding(false);
          setTimeout(() => setStage("bloom"), 400);
        }
      }
      if (s === "bloom" && held) {
        b.water = Math.min(60, b.water + 26 * dt);
        b.clock += 4 * dt;
        if (b.water >= BLOOM_G) {
          setHolding(false);
          setStage("wait");
        }
      }
      if (s === "wait") {
        b.bloomT += dt;
        b.clock += 6 * dt;
        if (b.bloomT >= 4) setStage("pour");
      }
      if (s === "pour") {
        b.clock += dt * (held ? 4 : 2);
        if (held) b.water = Math.min(260, b.water + 32 * dt);
        b.fill = Math.min(0.45, b.fill + (held ? 0.05 : 0.03) * dt);
        b.circling = Math.max(0, b.circling - 0.8 * dt);
        if (b.water >= TOTAL_G) {
          setHolding(false);
          setStage("drawdown");
        }
      }
      if (s === "drawdown") {
        b.clock = Math.min(184, b.clock + 14 * dt);
        b.fill = Math.min(FULL, b.fill + 0.12 * dt);
        if (b.fill >= FULL) {
          playDing();
          setStage("done");
        }
      }

      setLoop("grind", s === "grind" && held && b.grind < 1);
      setLoop("pour", held && (s === "bloom" || s === "pour"));
      setTrickleLevel(b.fill / FULL);
      setLoop("trickle", s === "pour" || s === "drawdown");
      if (s === "wait" && b.bloomT > 2 && Math.random() < 3 * dt) playBubble(0.9 + Math.random() * 0.2);

      // The kettle drifts back to centre when it isn't being steered.
      if (!(held && (s === "pour" || s === "bloom"))) b.kx += (0 - b.kx) * Math.min(1, 3 * dt);

      rerender((n) => (n + 1) % 1e6);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      stopLoops();
    };
  }, []);

  const holdable = stage === "grind" || stage === "bloom" || stage === "pour";
  const release = () => setHolding(false);

  const b = brew.current;
  const pouring = holding && (stage === "bloom" || stage === "pour");
  const ground = b.grind;
  // Height of the swelling coffee bed while it blooms.
  const swell =
    stage === "wait"
      ? Math.sin(Math.min(1, b.bloomT / 4) * Math.PI) * 10 + 6
      : stage === "pour" || stage === "drawdown" || stage === "done"
        ? 4
        : 0;
  const wet = Math.min(1, b.water / BLOOM_G);
  // How full the cone looks with water standing in it.
  const pool =
    stage === "pour"
      ? Math.min(1, (b.water - BLOOM_G) / 120)
      : stage === "drawdown"
        ? Math.max(0, 1 - (b.fill - 0.45) / 0.4)
        : 0;
  const dripping = stage === "pour" || stage === "drawdown" || (stage === "wait" && b.bloomT > 2);
  const spoutX = 556 + b.kx;
  const beanY = 60 + 252 * b.land;
  const copy = COPY[stage];
  const chip = Math.max(0, CHIPS.indexOf(stage === "wait" ? "bloom" : stage === "land" ? "grind" : stage));
  const grams = Math.round(stage === "grind" || stage === "land" ? 15 * ground : b.water);

  return (
    <div
      className={"ritual is-" + stage}
      onPointerDown={(e) => {
        if (!holdable) return;
        unlockAudio();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setHolding(true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerMove={(e) => {
        if (stage !== "pour" || !holding || !artRef.current) return;
        // Pointer in the drawing's coordinates (viewBox 290 100 620 540).
        const r = artRef.current.getBoundingClientRect();
        const x = 290 + ((e.clientX - r.left) / r.width) * 620;
        const y = 100 + ((e.clientY - r.top) / r.height) * 540;
        brew.current.kx = Math.max(-60, Math.min(60, x - CX));
        // Circling = the angle around the dripper keeps changing.
        const angle = Math.atan2(y - 330, x - CX);
        if (lastAngle.current !== null) {
          let d = angle - lastAngle.current;
          if (d > Math.PI) d -= 2 * Math.PI;
          if (d < -Math.PI) d += 2 * Math.PI;
          brew.current.circling = Math.min(1, brew.current.circling + Math.abs(d) * 0.25);
        }
        lastAngle.current = angle;
      }}
    >
      <div className="ritual__top mono">
        <span>FIRST CRACK · PART ONE · THE MORNING RITUAL</span>
        <button
          className="ritual__skip mono"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onEnter();
          }}
        >
          SKIP TO THE MUSEUM →
        </button>
      </div>

      <svg ref={artRef} className="ritual__art" viewBox="290 100 620 540" aria-label="Pour-over coffee">
        <defs>
          <linearGradient id="r-lac" x1="0" x2="1">
            <stop offset="0" stopColor="#4d1220" />
            <stop offset="0.2" stopColor="#80283a" />
            <stop offset="0.55" stopColor="#6E1F2F" />
            <stop offset="1" stopColor="#3b0d18" />
          </linearGradient>
          <linearGradient id="r-chrome" x1="0" x2="1">
            <stop offset="0" stopColor="#8f8a84" />
            <stop offset="0.25" stopColor="#f4f1ec" />
            <stop offset="0.5" stopColor="#b9b3ab" />
            <stop offset="0.75" stopColor="#eeeae4" />
            <stop offset="1" stopColor="#7f7a74" />
          </linearGradient>
          <linearGradient id="r-chromeV" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#f6f3ee" />
            <stop offset="0.55" stopColor="#b5afa7" />
            <stop offset="1" stopColor="#8a857f" />
          </linearGradient>
          <radialGradient id="r-coffee" cx="0.4" cy="0.4" r="0.7">
            <stop offset="0" stopColor="#6b3a1f" />
            <stop offset="0.7" stopColor="#3a1b0e" />
            <stop offset="1" stopColor="#b37a45" />
          </radialGradient>
          <radialGradient id="r-shadow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#2A0A12" stopOpacity="0.35" />
            <stop offset="1" stopColor="#2A0A12" stopOpacity="0" />
          </radialGradient>
          <clipPath id="mug-mouth">
            <ellipse cx="500" cy="440" rx="96" ry="19" />
          </clipPath>
          <clipPath id="cone-open">
            <ellipse cx="500" cy="306" rx="102" ry="12" />
          </clipPath>
          <clipPath id="bean-in">
            <rect x="290" y="0" width="620" height="306" />
            <ellipse cx="500" cy="306" rx="102" ry="12" />
          </clipPath>
        </defs>

        {/* Scale, styled like the machine's drip tray */}
        <ellipse cx="500" cy="632" rx="280" ry="14" fill="url(#r-shadow)" />
        <rect x="350" y="602" width="300" height="24" rx="7" fill="url(#r-chrome)" />
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x={366 + i * 23} y="607" width="12" height="6" rx="2" fill="rgba(0,0,0,0.2)" />
        ))}

        {/* The burgundy mug */}
        <path d="M604 470 q60 0 60 52 q0 50 -66 52" stroke="#5a1726" strokeWidth="20" fill="none" strokeLinecap="round" />
        <ellipse cx="500" cy="440" rx="104" ry="24" fill="#6E1F2F" />
        <g clipPath="url(#mug-mouth)">
          <rect x="390" y="410" width="220" height="80" fill="#1c070c" />
          <ellipse
            cx="500"
            cy={446 + (1 - b.fill) * 34}
            rx={96 * (0.84 + 0.16 * b.fill)}
            ry={19 * (0.84 + 0.16 * b.fill)}
            fill="url(#r-coffee)"
            opacity={b.fill > 0.02 ? 1 : 0}
          />
          {dripping &&
            [0, 1, 2].map((i) => (
              <circle key={i} className="ritual__drip" cx="500" cy="420" r="3.2" fill="#4a2414" style={{ animationDelay: `${i * 0.33}s` }} />
            ))}
        </g>
        <path d="M396 440 A104 24 0 0 0 604 440 L598 560 Q592 600 552 600 H448 Q408 600 402 560 Z" fill="url(#r-lac)" />
        <path d="M396 440 A104 24 0 0 0 604 440" fill="none" stroke="#8a2c3f" strokeWidth="5" />
        <g transform="translate(500 522)">
          <circle r="28" fill="none" stroke="#BCDDC4" strokeWidth="5" />
          <g transform="rotate(-28)">
            <ellipse rx="11.5" ry="17" fill="#BCDDC4" />
            <path d="M0 -14 C-5 -4 5 4 0 14" stroke="#6E1F2F" strokeWidth="3" fill="none" />
          </g>
        </g>
        <rect x="414" y="470" width="9" height="90" rx="4.5" fill="rgba(255,255,255,0.12)" />

        {(stage === "done" || stage === "drawdown") &&
          [0, 1, 2].map((i) => (
            <path
              key={i}
              className="wisp"
              style={{ animationDelay: `${i * 0.5}s` }}
              d={`M${468 + i * 32} ${stage === "done" ? 410 : 300} q-12 -24 0 -48 q12 -24 0 -48`}
              stroke="rgba(42,10,18,0.3)"
              strokeWidth="5"
              fill="none"
              strokeLinecap="round"
            />
          ))}

        {/* Chrome V60 on a lacquered collar. It lifts away when the cup is done. */}
        <g className={"ritual__dripper" + (stage === "done" ? " is-off" : "")}>
          <path d="M392 306 L608 306 L524 404 L476 404 Z" fill="url(#r-chrome)" />
          {[-60, -30, 0, 30, 60].map((d) => (
            <path key={d} d={`M${500 + d * 1.5} 312 L${500 + d * 0.3} 398`} stroke="rgba(0,0,0,0.12)" strokeWidth="2" />
          ))}
          <ellipse cx="500" cy="306" rx="110" ry="16" fill="url(#r-chromeV)" />
          <ellipse cx="500" cy="306" rx="102" ry="12" fill="#3a2a22" />
          <rect x="436" y="402" width="128" height="14" rx="6" fill="url(#r-lac)" />
          <path d="M606 318 Q648 320 644 346 Q640 368 592 366" stroke="#1c0f0a" strokeWidth="10" fill="none" strokeLinecap="round" />
          <g clipPath="url(#cone-open)">
            <ellipse cx="500" cy="306" rx="102" ry="12" fill={ground > 0.05 ? (wet > 0.1 ? "#3b1d0f" : "#6a4026") : "#3a2a22"} />
            {ground > 0.05 &&
              wet < 0.1 &&
              Array.from({ length: 14 }, (_, i) => (
                <circle key={i} cx={420 + ((i * 37) % 160)} cy={300 + ((i * 13) % 12)} r="1.6" fill="#8a5a36" />
              ))}
            {pool > 0 && (
              <>
                <ellipse cx="500" cy="306" rx={102 * Math.min(1, 0.5 + pool)} ry={12 * Math.min(1, 0.5 + pool)} fill="rgba(110,58,28,0.85)" />
                <ellipse cx="478" cy="303" rx="30" ry="3" fill="rgba(255,255,255,0.18)" />
              </>
            )}
            {stage === "wait" &&
              Array.from({ length: 9 }, (_, i) => (
                <circle
                  key={i}
                  className="ritual__bubble"
                  cx={430 + i * 17}
                  cy={302 + (i % 3) * 3}
                  r={2 + (i % 3)}
                  fill="none"
                  stroke="#d9b98a"
                  strokeWidth="1.5"
                  style={{ animationDelay: `${i * 0.21}s` }}
                />
              ))}
          </g>
          {swell > 0 && stage === "wait" && <ellipse cx="500" cy={306 - swell * 0.35} rx="86" ry={8 + swell * 0.5} fill="#3b1d0f" />}
        </g>

        {/* The bean from the bag drops in, then shrinks as it is ground */}
        {(stage === "land" || (stage === "grind" && ground < 1)) && (
          <g clipPath="url(#bean-in)">
            <g
              transform={`translate(500 ${Math.min(312, beanY)}) rotate(${b.land * 420}) scale(${0.75 * (1 - ground)})`}
              className={holding ? "ritual__jit" : ""}
            >
              <ellipse rx="15" ry="21" fill="#4a2716" />
              <path d="M-2 -17 C-7 -5 5 5 -1 17" stroke="#c69a66" strokeWidth="3" fill="none" />
              <ellipse cx="-6" cy="-7" rx="4" ry="8" fill="rgba(255,255,255,0.2)" />
            </g>
          </g>
        )}

        {pouring && (
          <path
            className="ritual__stream"
            d={`M${spoutX + 2} 210 Q${spoutX - 6} 250 ${500 + b.kx * 0.6} 304`}
            stroke="rgba(246,239,228,0.9)"
            strokeWidth="5"
            fill="none"
            strokeLinecap="round"
          />
        )}

        {/* Burgundy gooseneck kettle: follows the pointer and tilts while pouring */}
        <g
          className={"ritual__kettle" + (stage === "done" ? " is-off" : "")}
          transform={`translate(${b.kx} 0) rotate(${pouring ? -24 : 0} 720 190)`}
          style={{ transition: "transform 0.35s cubic-bezier(.2,.8,.2,1)" }}
        >
          <path d="M648 222 Q600 220 590 180 Q584 152 556 196" stroke="url(#r-chromeV)" strokeWidth="9" fill="none" strokeLinecap="round" />
          <path d="M640 250 Q630 140 720 132 Q810 140 800 250 Z" fill="url(#r-lac)" />
          <path d="M660 236 Q656 170 700 150" stroke="rgba(255,255,255,0.18)" strokeWidth="6" fill="none" strokeLinecap="round" />
          <rect x="632" y="244" width="176" height="16" rx="7" fill="url(#r-chrome)" />
          <path d="M800 170 Q862 170 854 214 Q848 242 800 238" stroke="#1c0f0a" strokeWidth="13" fill="none" />
          <ellipse cx="720" cy="134" rx="30" ry="8" fill="url(#r-chrome)" />
          <circle cx="720" cy="124" r="8" fill="url(#r-chrome)" />
        </g>

        {/* Scale display: grams and brew timer */}
        <g className="ritual__readout">
          <rect x="440" y="606" width="120" height="16" rx="3" fill="#12050a" />
          <text x="450" y="618">
            {String(grams).padStart(3, " ")}g
          </text>
          <text x="550" y="618" textAnchor="end">
            {formatClock(b.clock)}
          </text>
        </g>
      </svg>

      {/* Keyed on the stage so each step's copy animates in */}
      <div key={stage} className="ritual__copy">
        <div className="mono ritual__kicker">{copy.kicker}</div>
        <h1 className="title ritual__title">{copy.title}</h1>
        <p className="serif ritual__body">{copy.body}</p>
        {stage === "pour" && (
          <div className="mono ritual__hint">{b.circling > 0.35 ? "NICE, SLOW CIRCLES ✓" : "MOVE IN CIRCLES WHILE YOU HOLD"}</div>
        )}
      </div>

      <div className="ritual__foot">
        <div className="ritual__steps mono">
          {CHIPS.map((s, i) => (
            <span key={s} className={i < chip ? "is-done" : i === chip ? "is-now" : ""}>
              {String(i + 1).padStart(2, "0")}
            </span>
          ))}
        </div>
        {/* The whole screen is the hold target; this button is the visible cue. */}
        {copy.hold && (
          <button className={"hold hold--ritual" + (holding ? " is-holding" : "")} aria-label={copy.hold}>
            <span className="hold__ring" />
            <span className="mono">{copy.hold}</span>
          </button>
        )}
        {stage === "done" && (
          <button
            className="btn btn--primary mono ritual__enter"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onEnter();
            }}
          >
            ENTER THE MUSEUM →
          </button>
        )}
      </div>
    </div>
  );
}
