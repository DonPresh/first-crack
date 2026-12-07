"use client";

import gsap from "gsap";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { BURGUNDY, MINT, PAPER, WINE } from "@/lib/colors";
import { emit, goTo, on, type Target } from "@/lib/events";
import { journey, STOPS, type Section } from "@/lib/journey";
import { luminance, mixHex, smoothstep } from "@/lib/math";
import BrewBar from "./BrewBar";
import Collection from "./Collection";
import JourneyStops from "./JourneyStops";
import Photobooth from "./Photobooth";
import Smoke from "./Smoke";
import SoundToggle from "./SoundToggle";
import Stain from "./Stain";

/**
 * Part 2 · The museum. Rooms scroll vertically; Room 01, the journey, is one
 * sticky full-screen frame whose track slides sideways as you scroll down.
 */

/** Page colour behind the 3D scene for each section (`data-sec`) and panel (`data-panel`). */
const SECTION_BG: Record<string, string> = {
  hero: WINE,
  journey: BURGUNDY,
  collection: PAPER,
  brew: MINT,
  booth: WINE,
  outro: BURGUNDY,
  ...Object.fromEntries(STOPS.map((s, i) => ["stop-" + i, s.bg])),
};

const NAV: { id: Target; label: string; match: (current: string) => boolean }[] = [
  { id: "stop-0", label: "JOURNEY", match: (c) => c.startsWith("stop-") },
  { id: "collection", label: "COLLECTION", match: (c) => c === "collection" },
  { id: "brew", label: "BREW BAR", match: (c) => c === "brew" },
  { id: "booth", label: "PHOTOBOOTH", match: (c) => c === "booth" },
];

/** A panel's slot on the scroll axis: first it holds (t0→t1), then the track slides on (t1→t2). */
type Segment = {
  id: string;
  /** Track x where the panel starts, and where the slide after it ends. */
  left: number;
  to: number;
  hold: number;
  t0: number;
  t1: number;
  t2: number;
};

/** Page colour mid-journey: crossfade between neighbouring stops around each boundary. */
function journeyColor(position: number) {
  const i = Math.min(STOPS.length - 2, Math.floor(position));
  return mixHex(STOPS[i].bg, STOPS[i + 1].bg, smoothstep(position - i, 0.25, 0.75));
}

export default function Museum({ visible }: { visible: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const segments = useRef<Segment[]>([]);
  /** Total scroll distance the journey uses. */
  const runway = useRef(1);
  /** Eased scroll position within the journey. */
  const eased = useRef(0);

  const [frameHeight, setFrameHeight] = useState(0);
  const [local, setLocal] = useState(() => STOPS.map(() => 0));
  const [position, setPosition] = useState(0); // 0..5, which stop is in view
  const [current, setCurrent] = useState("hero");
  const [hudOn, setHudOn] = useState(false);
  const [picks, setPicks] = useState(["guji"]);
  const [enjoyed, setEnjoyed] = useState<{ drink: string; mug: string } | null>(null);

  /** Measure the panels and lay them out on the scroll axis. */
  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const vw = window.innerWidth;
    const panels = Array.from(track.querySelectorAll<HTMLElement>("[data-panel]"));
    const maxX = Math.max(0, track.scrollWidth - vw);
    let cursor = 0;
    segments.current = panels.map((panel, i) => {
      const left = Math.min(panel.offsetLeft, maxX);
      const to = panels[i + 1] ? Math.min(panels[i + 1].offsetLeft, maxX) : maxX;
      const hold = parseFloat(panel.dataset.hold || "0") * vw;
      const seg = { id: panel.dataset.panel!, left, to, hold, t0: cursor, t1: cursor + hold, t2: cursor + hold + Math.max(0, to - left) };
      cursor = seg.t2;
      return seg;
    });
    runway.current = Math.max(1, cursor);
    setFrameHeight(cursor + window.innerHeight);
  }, []);

  useLayoutEffect(() => {
    if (!visible) return;
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [visible, measure]);

  // The frame loop: map scroll to the track, publish journey state, crossfade the page colour.
  useEffect(() => {
    if (!visible) return;
    let frame = 0;

    const trackX = (s: number) => {
      for (const seg of segments.current) {
        if (s < seg.t1) return seg.left;
        if (s < seg.t2) return seg.left + (s - seg.t1);
      }
      return segments.current.at(-1)?.to ?? 0;
    };

    const tick = () => {
      const vw = innerWidth;
      const vh = innerHeight;
      const frameTop = frameRef.current ? frameRef.current.getBoundingClientRect().top + scrollY : 0;
      const target = Math.min(runway.current, Math.max(0, scrollY - frameTop));
      eased.current += (target - eased.current) * 0.14;
      if (Math.abs(target - eased.current) < 0.3) eased.current = target;
      const s = eased.current;

      const x = trackX(s);
      if (trackRef.current) trackRef.current.style.transform = `translate3d(${-x}px,0,0)`;

      // Each stop's scene runs from half a screen before its hold to the end of it.
      const sceneT = segments.current.map((seg) => Math.min(1, Math.max(0, (s - (seg.t0 - vw * 0.5)) / (seg.hold + vw * 0.5))));
      const pos = Math.min(STOPS.length - 1, Math.max(0, x / vw));
      journey.local = sceneT;
      journey.progress = pos / (STOPS.length - 1);
      journey.active = scrollY > frameTop - vh * 0.55 && scrollY < frameTop + runway.current + vh * 0.45;
      journey.heroY = Math.min(1.5, Math.max(0, scrollY / vh));

      // Which section crosses the middle of the screen, and the blended page colour.
      const sections = Array.from(rootRef.current?.querySelectorAll<HTMLElement>("[data-sec]") ?? []);
      const mid = vh / 2;
      const colorOf = (sec: string) => (sec === "journey" ? journeyColor(pos) : (SECTION_BG[sec] ?? WINE));
      let bg = colorOf(sections[0]?.dataset.sec ?? "hero");
      let inView = "hero";
      sections.forEach((el, i) => {
        const r = el.getBoundingClientRect();
        if (r.top <= mid && r.bottom > mid) inView = el.dataset.sec!;
        if (i > 0) {
          const blend = smoothstep(mid - r.top, -vh * 0.22, vh * 0.22);
          if (blend > 0) bg = mixHex(bg, colorOf(el.dataset.sec!), blend);
        }
      });
      journey.bg = bg;
      document.documentElement.style.setProperty("--fg", luminance(bg) > 0.55 ? WINE : PAPER);

      journey.section = ["collection", "brew", "booth", "outro"].includes(inView) ? (inView as Section) : "";
      journey.brew = journey.section !== "";

      setLocal((prev) => (prev.some((v, i) => Math.abs(v - sceneT[i]) > 0.002) ? sceneT : prev));
      setPosition(pos);
      setCurrent(inView === "journey" ? "stop-" + Math.round(pos) : inView);
      setHudOn(inView === "journey");
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible]);

  // Navigation: jump to targets, step with arrows, and snap so the track never rests between stops.
  useEffect(() => {
    if (!visible) return;

    const frameTop = () => frameRef.current!.getBoundingClientRect().top + scrollY;

    const offGoto = on("fc-goto", (target) => {
      if (target === "hero") return window.scrollTo({ top: 0, behavior: "smooth" });
      if (target.startsWith("stop-")) {
        const seg = segments.current.find((s) => s.id === target);
        if (!seg || !frameRef.current) return;
        // Land near the end of the hold so the scene has played.
        return window.scrollTo({ top: frameTop() + seg.t0 + seg.hold * 0.92, behavior: "smooth" });
      }
      document.querySelector(`[data-sec='${target}']`)?.scrollIntoView({ behavior: "smooth" });
    });

    const offStep = on("fc-step", (dir) => {
      const segs = segments.current;
      let i = segs.findIndex((seg) => eased.current < seg.t1 + (seg.t2 - seg.t1) / 2);
      if (i === -1) i = segs.length - 1;
      const next = Math.min(segs.length - 1, Math.max(0, i + dir));
      goTo(segs[next].id as Target);
    });

    const onKey = (e: KeyboardEvent) => {
      if (!journey.active || (e.target as HTMLElement | null)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight") emit("fc-step", 1);
      if (e.key === "ArrowLeft") emit("fc-step", -1);
    };

    // When scrolling stops mid-slide, finish the move to the nearer stop.
    let settleTimer = 0;
    const settle = () => {
      const segs = segments.current;
      if (!frameRef.current || !segs.length) return;
      const top = frameTop();
      const s = scrollY - top;
      if (s <= 0 || s >= runway.current) return;
      const i = segs.findIndex((seg) => s > seg.t1 + 2 && s < seg.t2 - 2);
      if (i === -1 || !segs[i + 1]) return;
      const seg = segs[i];
      const back = (s - seg.t1) / (seg.t2 - seg.t1) < 0.5;
      window.scrollTo({ top: top + (back ? seg.t1 - 1 : segs[i + 1].t0 + segs[i + 1].hold * 0.6), behavior: "smooth" });
    };
    const onScroll = () => {
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(settle, 220);
    };

    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("keydown", onKey);
    return () => {
      offGoto();
      offStep();
      removeEventListener("keydown", onKey);
      removeEventListener("scroll", onScroll);
      clearTimeout(settleTimer);
    };
  }, [visible]);

  // Entrance: back to the top, hero lines rise out of their masks.
  useEffect(() => {
    if (!visible || !rootRef.current) return;
    window.scrollTo(0, 0);
    gsap.fromTo(
      rootRef.current.querySelectorAll("[data-in]"),
      { yPercent: 110, opacity: 0 },
      { yPercent: 0, opacity: 1, duration: 1.2, stagger: 0.07, ease: "expo.out", delay: 0.25 },
    );
  }, [visible]);

  if (!visible) return null;

  const stop = STOPS[Math.round(position)];

  return (
    <div ref={rootRef} className="main">
      <nav className="hero__nav mono">
        <button className="hero__logo" onClick={() => goTo("hero")}>
          FIRST CRACK
        </button>
        <div className="hero__links">
          {NAV.map((item) => (
            <button key={item.id} className={item.match(current) ? "is-on" : ""} onClick={() => goTo(item.id)}>
              {item.label}
            </button>
          ))}
          <SoundToggle />
        </div>
      </nav>

      <Smoke />

      <section className="hero__main" data-sec="hero">
        <Stain className="stain stain--hero" seed={11} color="#a05a32" />
        <div className="hero__text">
          <div className="mask">
            <div className="mono hero__kicker" data-in>
              EST. 2026 · A MUSEUM OF THE BEAN · OPEN DAILY FROM FIRST LIGHT
            </div>
          </div>
          <div className="mask">
            <h1 className="title hero__title" data-in>
              First
            </h1>
          </div>
          <div className="mask">
            <h1 className="title hero__title hero__title--b" data-in>
              <em>crack.</em>
            </h1>
          </div>
          <div className="mask">
            <p className="serif hero__lede" data-in>
              Two things crack before your first sip. The bean, popping open in the roaster. And the dawn, with that{" "}
              <em>early-morning longing</em> for a cup. Follow this one from cherry to cup.
            </p>
          </div>
        </div>
        <div className="hero__cue mono">
          <span>THE EXHIBITION STARTS BELOW</span>
          <span className="hero__arrow">↓</span>
        </div>
        <div className="gallery-floor" aria-hidden />
      </section>

      <section ref={frameRef} className="frame" data-sec="journey" style={{ height: frameHeight }}>
        <div className="frame__sticky">
          <div ref={trackRef} className="track">
            <JourneyStops local={local} near={position} />
          </div>
          <div className={"hud mono" + (hudOn ? " is-on" : "")} style={{ color: stop.fg }}>
            <div className="hud__bars">
              {STOPS.map((s, i) => (
                <button key={s.no} className="hud__seg" onClick={() => goTo(`stop-${i}`)} aria-label={s.title}>
                  <i style={{ transform: `scaleX(${Math.min(1, Math.max(0, position - i + 1))})` }} />
                </button>
              ))}
            </div>
            <div className="hud__row">
              <span>ROOM 01 · THE JOURNEY</span>
              <span className="hud__ctrl">
                <button onClick={() => emit("fc-step", -1)} aria-label="Previous">
                  ←
                </button>
                {stop.no} / {String(STOPS.length).padStart(2, "0")}
                <button onClick={() => emit("fc-step", 1)} aria-label="Next">
                  →
                </button>
              </span>
              <span className="hud__scroll">SCROLL →</span>
            </div>
          </div>
        </div>
      </section>

      <Collection
        picks={picks}
        // Keep one or two bags; a third replaces the oldest.
        onToggle={(id) => setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-2)))}
      />

      <section className="sec sec--brew" data-sec="brew">
        <BrewBar picks={picks} onEnjoy={(drink, mug) => setEnjoyed({ drink, mug })} />
      </section>

      <section className="sec sec--booth" data-sec="booth">
        <Photobooth drink={enjoyed?.drink ?? null} mugColor={enjoyed?.mug ?? MINT} />
      </section>

      <section className="sec outro" data-sec="outro">
        <div className="outro__inner">
          <div className="mono">THANK YOU FOR VISITING</div>
          <h2 className="title">
            Same time
            <br />
            <em>tomorrow?</em>
          </h2>
          <p className="serif">The museum opens every morning, right around the first crack of dawn.</p>
          <div className="brew__actions">
            <button className="btn btn--light mono" onClick={() => goTo("brew")}>
              BREW ANOTHER ↺
            </button>
            <button className="btn btn--ghost-light mono" onClick={() => goTo("hero")}>
              BACK TO THE START ↑
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
