import { STOPS } from "@/lib/journey";
import { SCENES } from "./Scenes";

/**
 * Room 01's six panels on the horizontal track. Each holds for one screen of
 * scroll (`data-hold`) while its scene plays, and its placard slides in against
 * the motion. Scenes only mount within about one panel of the viewport.
 */
export default function JourneyStops({ local, near }: { local: number[]; near: number }) {
  return (
    <>
      {STOPS.map((stop, i) => {
        const Scene = SCENES[i];
        const t = local[i] ?? 0;
        const reveal = Math.min(1, t * 2.2);
        return (
          <article key={stop.no} className={"panel stop stop--" + i} data-panel={"stop-" + i} data-hold="1" style={{ color: stop.fg }}>
            <div className="mono stop__chapter">ROOM 01 · THE JOURNEY · EXHIBIT {stop.no}</div>
            <div className="stop__inner" style={{ opacity: reveal, transform: `translateX(${(1 - reveal) * 60}px)` }}>
              <div className="mono stop__meta" style={{ color: stop.accent }}>
                {stop.meta}
              </div>
              <div className="title stop__no">{stop.no}</div>
              <h2 className="title stop__title">{stop.title}</h2>
              <div className="mono stop__plate">{stop.plate}</div>
              <p className="serif stop__body">{stop.body}</p>
            </div>
            <div className="stop__scene">{Math.abs(i - near) < 1.3 && <Scene t={t} />}</div>
          </article>
        );
      })}
    </>
  );
}
