"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DRINKS,
  guideFor,
  LIQUID,
  MUGS,
  milkVerdict,
  originById,
  ORIGINS,
  placeName,
  shotVerdict,
  STEP_LABEL,
  stepsFor,
  type Drink,
  type Layer,
  type Step,
} from "@/lib/brew";
import { goTo } from "@/lib/events";
import { playDing, playTamp, setLoop, stopLoops, unlockAudio } from "@/lib/sound";
import Bag from "./Bag";
import Machine, { Glass, type MachineAnim } from "./Machine";
import Mug from "./Mug";

/**
 * Room 03 · The brew bar. Pick a drink from the dial around the machine, then
 * brew it step by step: every step is a hold, with live numbers and a verdict.
 */

type Stage = "menu" | Step;

const TITLES: Record<Step, string> = {
  load: "Load the beans.",
  grind: "Grind.",
  tamp: "Dose & tamp.",
  water: "Hot water first.",
  pull: "Pull the shot.",
  steam: "Steam the milk.",
  mug: "", // "Your latte.", filled in below
};

const HOLD_LABEL: Partial<Record<Step, string>> = {
  grind: "HOLD TO GRIND",
  tamp: "HOLD TO TAMP",
  water: "HOLD FOR WATER",
  pull: "HOLD TO PULL",
  steam: "HOLD TO STEAM",
};

/** Seconds of shot time at which a pull is "right in the window". */
const IDEAL_SHOT = 28;

const freshBrew = () => ({
  /** Grams poured into the hopper, per bag. */
  poured: {} as Record<string, number>,
  ground: 0, // g
  tamp: 0, // 0..1
  water: 0, // ml
  shot: 0, // s
  temp: 5, // °C, milk
});

export default function BrewBar({ picks, onEnjoy }: { picks: string[]; onEnjoy: (drink: string, mugColor: string) => void }) {
  const dialRef = useRef<HTMLDivElement>(null);
  const machineRef = useRef<SVGSVGElement>(null);
  const brew = useRef(freshBrew());
  const [, rerender] = useState(0);
  const refresh = () => rerender((n) => n + 1);

  const [stage, setStage] = useState<Stage>("menu");
  const [drink, setDrink] = useState<Drink | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [holding, setHolding] = useState(false);
  /** The bag tipped over the hopper, and where it sits within the dial. */
  const [docked, setDocked] = useState<string | null>(null);
  const [dockAt, setDockAt] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<{ id: string; x: number; y: number } | null>(null);
  const [locked, setLocked] = useState(false);
  const [verdict, setVerdict] = useState<string | null>(null);
  /** The current step has reached its goal. */
  const [stepDone, setStepDone] = useState(false);
  const [mug, setMug] = useState(MUGS[0]);
  const [logo, setLogo] = useState(true);
  const [enjoyed, setEnjoyed] = useState(false);

  const dose = drink?.dose ?? 18;
  const yieldG = dose * 2;
  const b = brew.current;
  const pouredTotal = Object.values(b.poured).reduce((sum, g) => sum + g, 0);
  const steps = drink ? stepsFor(drink) : [];
  const stepIndex = steps.indexOf(stage as Step);

  const nextStep = useCallback(() => {
    if (!drink) return;
    const all = stepsFor(drink);
    setStage(all[Math.min(all.length - 1, all.indexOf(stage as Step) + 1)]);
    setVerdict(null);
    setStepDone(false);
    setHolding(false);
  }, [drink, stage]);

  const stageRef = useRef(stage);
  stageRef.current = stage;
  const dockedRef = useRef(docked);
  dockedRef.current = docked;

  // While a hold is down, advance the current step every frame.
  useEffect(() => {
    if (!holding) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const r = brew.current;
      const poured = Object.values(r.poured).reduce((sum, g) => sum + g, 0);
      switch (stageRef.current) {
        case "load":
          // The hopper holds up to 1.6 doses.
          if (dockedRef.current && poured < dose * 1.6) r.poured[dockedRef.current] = (r.poured[dockedRef.current] || 0) + 7 * dt;
          break;
        case "grind":
          r.ground = Math.min(dose, poured, r.ground + 6 * dt);
          if (r.ground >= Math.min(dose, poured) - 0.01) {
            setHolding(false);
            setStepDone(true);
            setVerdict(`${r.ground.toFixed(1)}g ground, fine as table salt.`);
          }
          break;
        case "tamp":
          r.tamp = Math.min(1, r.tamp + dt / 0.9);
          if (r.tamp >= 1) {
            setHolding(false);
            setLocked(true);
            setStepDone(true);
            setVerdict("Level, firm, locked in.");
          }
          break;
        case "water":
          r.water = Math.min(220, r.water + 70 * dt);
          break;
        case "pull":
          r.shot = Math.min(48, r.shot + 6 * dt);
          break;
        case "steam":
          r.temp = Math.min(88, r.temp + 15 * dt);
          break;
      }
      refresh();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [holding, dose]);

  // Machine sounds follow the hold.
  useEffect(() => {
    setLoop("rattle", holding && stage === "load" && !!docked);
    setLoop("grind", holding && stage === "grind");
    setLoop("pour", holding && stage === "water");
    setLoop("shot", holding && stage === "pull");
    setLoop("steam", holding && stage === "steam");
    if (holding) unlockAudio();
    return () => stopLoops();
  }, [holding, stage, docked]);

  useEffect(() => {
    if (stage === "tamp" && locked) playTamp();
  }, [stage, locked]);

  useEffect(() => {
    if (stage === "mug") playDing();
  }, [stage]);

  /** Letting go ends the timed steps with a verdict. */
  const release = () => {
    if (!holding) return;
    setHolding(false);
    const r = brew.current;
    if (stage === "pull" && r.shot > 2) {
      setVerdict(shotVerdict(r.shot));
      setStepDone(true);
    }
    if (stage === "steam" && r.temp > 15) {
      setVerdict(milkVerdict(r.temp));
      setStepDone(true);
    }
    if (stage === "water") {
      if (r.water >= 110) {
        setVerdict(`${Math.round(r.water)}ml of hot water in.`);
        setStepDone(true);
      } else {
        setVerdict("Keep going, about 150ml.");
      }
    }
  };

  const startOver = () => {
    setEnjoyed(false);
    brew.current = freshBrew();
    setStage("menu");
    setDrink(null);
    setDocked(null);
    setLocked(false);
    setVerdict(null);
    setStepDone(false);
    setHolding(false);
  };

  const choose = (d: Drink) => {
    brew.current = freshBrew();
    setDrink(d);
    setStage("load");
    setDocked(null);
    setLocked(false);
    setVerdict(null);
    setStepDone(false);
  };

  const hopperRect = () => machineRef.current?.querySelector(".machine__hopper")?.getBoundingClientRect();

  /** Tip a bag over the hopper. */
  const dock = (id: string) => {
    const hopper = hopperRect();
    const dial = dialRef.current?.getBoundingClientRect();
    if (hopper && dial) setDockAt({ x: hopper.left + hopper.width / 2 - dial.left, y: hopper.top - dial.top });
    setDocked(id);
  };

  /** Generous drop zone around the hopper. */
  const overHopper = (x: number, y: number) => {
    const r = hopperRect();
    return !!r && x > r.left - 60 && x < r.right + 60 && y > r.top - 96 && y < r.bottom + 60;
  };

  const startDrag = (id: string) => (e: React.PointerEvent) => {
    e.preventDefault();
    const x0 = e.clientX;
    const y0 = e.clientY;
    setDragging({ id, x: x0, y: y0 });
    const move = (ev: PointerEvent) => setDragging({ id, x: ev.clientX, y: ev.clientY });
    const up = (ev: PointerEvent) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      setDragging(null);
      // A tap docks the bag too.
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6 || overHopper(ev.clientX, ev.clientY)) dock(id);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  };

  // ------------------------------------------------ what the glass under the group head shows
  const espressoShare = drink?.final.find(([liquid]) => liquid === "espresso")?.[1] ?? 0.2;
  const glass: Layer[] = [];
  if (drink) {
    if (b.water > 0) glass.push(["water", Math.min(0.55, (b.water / 150) * 0.5)]);
    const shotPulled = stepIndex > steps.indexOf("pull") || (stage === "pull" && stepDone);
    if (drink.water && shotPulled) {
      glass.length = 0;
      glass.push(...drink.final);
    } else if (b.shot > 0) {
      glass.push(["espresso", espressoShare * Math.min(1.4, b.shot / IDEAL_SHOT)]);
      glass.push(["crema", 0.045 * Math.min(1, b.shot / 10)]);
    }
    if (stage === "steam" && stepDone) {
      glass.length = 0;
      glass.push(...drink.final);
    }
  }

  const readout = (() => {
    if (!drink) return hovered !== null ? DRINKS[hovered].short : "READY";
    switch (stage) {
      case "load":
        return `${pouredTotal.toFixed(1)} / ${dose}g`;
      case "grind":
        return `GRIND ${b.ground.toFixed(1)}g`;
      case "tamp":
        return locked ? "LOCKED" : `TAMP ${Math.round(b.tamp * 100)}%`;
      case "water":
        return `${Math.round(b.water)}ml`;
      case "pull":
        // Yield grows in step with time: the ideal shot gives the target yield.
        return `${b.shot.toFixed(0)}s · ${Math.round((b.shot * yieldG) / IDEAL_SHOT)}g`;
      case "steam":
        return `${Math.round(b.temp)}°C`;
      default:
        return "ENJOY";
    }
  })();

  const anim: MachineAnim = holding ? (stage === "load" ? null : (stage as MachineAnim)) : stage === "tamp" && locked ? "tamp" : null;
  const gauge = holding && stage === "pull" ? 0.72 + Math.sin(performance.now() / 90) * 0.02 : holding && stage === "steam" ? 0.35 : 0;
  const hopperFill = Math.max(0, Math.min(1, (pouredTotal - b.ground) / (dose * 1.6)));

  /** "Guji" for one bag, "Guji 60% · Huila 40%" for a blend. */
  const blend = (() => {
    const used = Object.entries(b.poured).filter(([, g]) => g > 0.2);
    if (!used.length) return "";
    if (used.length === 1) return originById(used[0][0]).name;
    return used.map(([id, g]) => `${placeName(originById(id))} ${Math.round((g / pouredTotal) * 100)}%`).join(" · ");
  })();

  const guide = (() => {
    if (!drink) return "";
    switch (stage) {
      case "load":
        return `Drag a bag from your bar onto the hopper, then press and hold to pour. You need ${dose}g. Pour from two bags to make a blend.`;
      case "grind":
        return guideFor(drink, "grind") + " Press and hold to grind.";
      case "tamp":
        return guideFor(drink, "tamp") + " Press and hold to tamp.";
      case "water":
        return guideFor(drink, "water") + " Hold to pour, let go at about 150ml.";
      case "pull":
        return guideFor(drink, "pull") + " Hold to pull. Let go when you think it’s right.";
      case "steam":
        return guideFor(drink, "steam") + " Hold to steam, let go in the sweet spot.";
      default:
        return "";
    }
  })();

  const title = !drink ? "What are we brewing?" : stage === "mug" ? `Your ${drink.name.toLowerCase()}.` : stage === "menu" ? "" : TITLES[stage];
  const holdLabel = stage === "load" ? (docked ? "HOLD TO POUR" : "DRAG A BAG UP") : (HOLD_LABEL[stage as Step] ?? "HOLD TO STEAM");
  const canAdvance = stage === "load" ? pouredTotal >= dose * 0.9 : stepDone;
  const mugTop = drink ? LIQUID[drink.final[drink.final.length - 1][0]] : LIQUID.crema;
  const dockedOrigin = docked ? originById(docked) : undefined;
  const draggedOrigin = dragging ? originById(dragging.id) : undefined;
  const drinkIndex = drink ? DRINKS.indexOf(drink) : null;
  /** Where the dial's hand points: the chosen drink, else the hovered one, else it sweeps. */
  const pointed = drinkIndex ?? hovered;

  const holdHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (stage === "load" && !docked) return;
      if (stepDone && stage !== "load") return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setHolding(true);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  };

  return (
    <section id="brew" className={"brew is-" + stage}>
      <header className="brew__head">
        <div className="mono brew__kicker">
          ROOM 03 · THE BREW BAR{drink ? ` · ${drink.name.toUpperCase()}` : ""}
        </div>
        {/* Keys restart the entrance animation whenever the copy changes. */}
        <h2 key={title} className="title brew__title">
          {title}
        </h2>
        <p key={stage + (drink?.id ?? "")} className="serif brew__copy">
          {stage === "menu"
            ? "Turn the dial. Pick a drink from around the machine and brew it yourself, hands on, shot by shot."
            : stage === "mug"
              ? `${blend}. Pick a mug to pour it into.`
              : guide}
        </p>
        {drink && (
          <div className="brew__progress" aria-hidden>
            {steps.map((s, i) => (
              <span key={s} className={i < stepIndex ? "is-done" : i === stepIndex ? "is-now" : ""} />
            ))}
          </div>
        )}
        {drink && steps[stepIndex + 1] && (
          <div className="mono brew__next">
            STEP {stepIndex + 1} OF {steps.length} · NEXT: {STEP_LABEL[steps[stepIndex + 1]]}
          </div>
        )}
      </header>

      {stage === "mug" ? (
        <div className={"brew__mug" + (enjoyed ? " is-enjoyed" : "")}>
          <Mug color={mug.color} ink={mug.ink} logo={logo} top={mugTop} />
        </div>
      ) : (
        <div ref={dialRef} className="dial">
          <div
            className={"dial__hand" + (pointed === null ? " is-idle" : "")}
            style={pointed === null ? undefined : { transform: `rotate(${(pointed / DRINKS.length) * 360}deg)` }}
          />
          {/* Eight drinks around the machine like a clock face */}
          {DRINKS.map((d, i) => {
            const a = ((i / DRINKS.length) * 360 - 90) * (Math.PI / 180);
            const faded = drinkIndex !== null && drinkIndex !== i;
            return (
              <button
                key={d.id}
                className={"cup" + (drinkIndex === i ? " is-on" : "") + (faded ? " is-faded" : "")}
                style={{ left: `${50 + Math.cos(a) * 43}%`, top: `${50 + Math.sin(a) * 43}%` }}
                onMouseEnter={() => !drink && setHovered(i)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => !drink && choose(d)}
                disabled={!!drink && drinkIndex !== i}
              >
                <svg viewBox="0 0 56 64" width="44" height="50" aria-hidden>
                  <Glass layers={d.final} w={56} h={64} uid={"cup-" + d.id} />
                </svg>
                <span className="mono">{d.short}</span>
              </button>
            );
          })}
          <div className="dial__machine">
            <Machine
              ref={machineRef}
              anim={anim}
              layers={glass}
              readout={readout}
              hopper={hopperFill}
              dose={Math.min(1, b.ground / dose)}
              locked={locked}
              gauge={gauge}
            />
          </div>
          {stage === "load" && dockedOrigin && (
            <div className={"dock" + (holding ? " is-pouring" : "")} style={{ left: dockAt.x, top: dockAt.y }} {...holdHandlers}>
              <div className="dock__bag">
                <Bag origin={dockedOrigin} />
              </div>
              <div className="dock__stream">
                {Array.from({ length: 7 }, (_, i) => (
                  <i key={i} style={{ animationDelay: `${i * 0.07}s`, left: `${(i % 3) * 7 - 7}px` }} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="brew__controls">
        {stage === "menu" && (
          <div className="mono brew__hint">{hovered !== null ? `${DRINKS[hovered].name} · ${DRINKS[hovered].note}` : "HOVER A CUP · CLICK TO BREW"}</div>
        )}

        {/* Your bar: the bags picked in the collection */}
        {stage === "load" && (
          <div className="shelf">
            {picks.length === 0 && (
              <p className="serif">
                Your bar is empty.{" "}
                <button className="link" onClick={() => goTo("collection")}>
                  Pick beans in the collection ←
                </button>
              </p>
            )}
            {ORIGINS.filter((o) => picks.includes(o.id)).map((o) => (
              <div
                key={o.id}
                className={"shelf__item" + (docked === o.id ? " is-docked" : "") + (dragging?.id === o.id ? " is-dragging" : "")}
                onPointerDown={startDrag(o.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && dock(o.id)}
                aria-label={`Use ${o.name}`}
              >
                <Bag origin={o} />
                <div className="shelf__meta">
                  <span className="serif">{o.name}</span>
                  <span className="mono">{o.notes}</span>
                  <span className="mono shelf__g">{(b.poured[o.id] || 0).toFixed(1)}g</span>
                </div>
              </div>
            ))}
            {picks.length > 0 && (
              <button className="mono shelf__swap" onClick={() => goTo("collection")}>
                ← SWAP BEANS
                <br />
                IN THE COLLECTION
              </button>
            )}
          </div>
        )}

        {stage !== "menu" && stage !== "mug" && (
          <div className="brew__row">
            {(!stepDone || stage === "load") && (
              <button className={"hold" + (holding ? " is-holding" : "") + (stage === "load" && !docked ? " is-off" : "")} {...holdHandlers}>
                <span className="hold__ring" />
                <span className="mono">{holdLabel}</span>
              </button>
            )}
            {verdict && <p className="serif brew__verdict">{verdict}</p>}
            <div className="brew__actions">
              {stepDone && (stage === "pull" || stage === "steam" || stage === "water") && (
                <button
                  className="btn mono"
                  onClick={() => {
                    const r = brew.current;
                    if (stage === "pull") r.shot = 0;
                    if (stage === "steam") r.temp = 5;
                    if (stage === "water") r.water = 0;
                    setVerdict(null);
                    setStepDone(false);
                    refresh();
                  }}
                >
                  TRY AGAIN
                </button>
              )}
              {canAdvance && (
                <button className="btn btn--primary mono" onClick={nextStep}>
                  {stage === "load" ? "GRIND IT ↗" : "NEXT ↗"}
                </button>
              )}
              <button className="btn btn--ghost mono" onClick={startOver}>
                START OVER
              </button>
            </div>
          </div>
        )}

        {stage === "mug" && (
          <div className="brew__row">
            <div className="brew__swatches">
              {MUGS.map((m) => (
                <button key={m.id} aria-label={m.id} className={"swatch" + (m.id === mug.id ? " is-on" : "")} style={{ background: m.color }} onClick={() => setMug(m)} />
              ))}
            </div>
            <label className="brew__toggle mono">
              <input type="checkbox" checked={logo} onChange={(e) => setLogo(e.target.checked)} />
              <span className="brew__switch" />
              BEAN LOGO
            </label>
            {enjoyed && <p className="serif brew__verdict">Enjoy it. You made that {drink?.name.toLowerCase()} yourself.</p>}
            <div className="brew__actions">
              {enjoyed ? (
                <button className="btn btn--primary mono" onClick={() => goTo("booth")}>
                  TAKE IT TO THE PHOTOBOOTH →
                </button>
              ) : (
                <button
                  className="btn btn--primary mono"
                  onClick={() => {
                    setEnjoyed(true);
                    if (drink) onEnjoy(drink.name, mug.color);
                  }}
                >
                  ENJOY YOUR DRINK ☕
                </button>
              )}
              <button className="btn mono" onClick={startOver}>
                BREW ANOTHER ↗
              </button>
            </div>
          </div>
        )}
      </div>

      {/* The bag being dragged follows the pointer above everything */}
      {dragging &&
        draggedOrigin &&
        createPortal(
          <div className={"drag-ghost" + (overHopper(dragging.x, dragging.y) ? " is-over" : "")} style={{ left: dragging.x, top: dragging.y }}>
            <Bag origin={draggedOrigin} />
          </div>,
          document.body,
        )}
    </section>
  );
}
