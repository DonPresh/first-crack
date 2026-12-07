"use client";

import gsap from "gsap";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import Gate from "@/components/Gate";
import Loader from "@/components/Loader";
import Museum from "@/components/Museum";
import Ritual from "@/components/Ritual";
import SoundToggle from "@/components/SoundToggle";
import { isPhase, type Phase } from "@/lib/phase";
import { playBagTear, playBeanLand, playBeanSpill, setMusic, stopLoops, unlockAudio } from "@/lib/sound";

/** WebGL needs the browser, so the 3D layer is loaded on the client only. */
const Experience = dynamic(() => import("@/components/three/Experience"), { ssr: false });

export default function Page() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [loaded, setLoaded] = useState(false);
  const wipe = useRef<HTMLDivElement>(null);

  // `?phase=ritual` (or any phase) skips straight there, for development.
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get("phase");
    if (isPhase(requested)) {
      setLoaded(true);
      setPhase(requested);
    }
  }, []);

  useEffect(() => {
    // The page only scrolls once inside the museum.
    document.body.classList.toggle("locked", phase !== "entered");
    if (phase === "spilling") playBeanSpill();
    if (phase === "falling") setTimeout(playBeanLand, 900);
    if (phase === "entered") {
      stopLoops();
      setMusic(true);
    }
  }, [phase]);

  /** The visitor opens the bag. With reduced motion, skip the intro animation. */
  const open = useCallback(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    unlockAudio();
    playBagTear();
    setPhase(reduced ? "ritual" : "opening");
  }, []);

  /** A circular wipe: close in from the centre, switch phase underneath, open out from the bottom. */
  const wipeTo = useCallback((next: Phase) => {
    const el = wipe.current;
    gsap
      .timeline()
      .set(el, { display: "block", clipPath: "circle(0% at 50% 50%)" })
      .to(el, { clipPath: "circle(75% at 50% 50%)", duration: 0.55, ease: "power3.in" })
      .call(() => setPhase(next))
      .to(el, { clipPath: "circle(0% at 50% 100%)", duration: 1, ease: "expo.inOut", delay: 0.15 })
      .set(el, { display: "none" });
  }, []);

  return (
    <>
      <Experience phase={phase} setPhase={setPhase} onCover={() => wipeTo("ritual")} onOpenRequest={open} />
      <div className="vignette" aria-hidden />
      <div className="grain-overlay" aria-hidden />
      <Gate visible={phase === "gate"} onOpen={open} />
      {phase === "ritual" && <Ritual onEnter={() => wipeTo("entered")} />}
      <Museum visible={phase === "entered"} />
      {phase !== "loading" && phase !== "entered" && <SoundToggle className="sound-toggle--float" />}
      <div ref={wipe} className="wipe" aria-hidden />
      {!loaded && (
        <Loader
          onDone={() => {
            setLoaded(true);
            setPhase((p) => (p === "loading" ? "gate" : p));
          }}
        />
      )}
    </>
  );
}
