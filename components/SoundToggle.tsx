"use client";

import { useEffect, useState } from "react";
import { isMuted, onMuteChange, setMuted, unlockAudio } from "@/lib/sound";

export default function SoundToggle({ className = "" }: { className?: string }) {
  const [muted, setMutedState] = useState(false);

  useEffect(() => {
    setMutedState(isMuted());
    return onMuteChange(setMutedState);
  }, []);

  return (
    <button
      className={"sound-toggle mono " + className}
      aria-pressed={!muted}
      aria-label={muted ? "Turn sound on" : "Turn sound off"}
      // Keep the press away from hold-to-act surfaces underneath (the ritual).
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        unlockAudio();
        setMuted(!muted);
      }}
    >
      <span className={"sound-toggle__bars" + (muted ? " is-off" : "")} aria-hidden>
        <i />
        <i />
        <i />
      </span>
      {muted ? "SOUND OFF" : "SOUND ON"}
    </button>
  );
}
