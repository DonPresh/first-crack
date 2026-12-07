import type { Origin } from "@/lib/brew";
import { WINE } from "@/lib/colors";

const GROTESK = "'Familjen Grotesk', sans-serif";

/** A flat SVG coffee bag with the wordmark and an origin label, coloured per origin. */
export default function Bag({ origin }: { origin: Origin }) {
  const [place, country = ""] = origin.short.split(" · ");
  return (
    <svg viewBox="0 0 90 120" className="bag" aria-hidden>
      <path d="M8 18 Q8 12 14 12 H76 Q82 12 82 18 L86 108 Q86 116 78 116 H12 Q4 116 4 108 Z" fill={origin.bag} />
      {/* Folded top */}
      <rect x="8" y="4" width="74" height="12" rx="2" fill={origin.bag} />
      <rect x="8" y="4" width="74" height="12" rx="2" fill="rgba(0,0,0,0.1)" />
      <line x1="10" y1="22" x2="80" y2="22" stroke="rgba(0,0,0,0.12)" strokeWidth="1.5" />
      <text x="14" y="40" fontFamily={GROTESK} fontWeight="800" fontSize="13" fill={origin.ink}>
        FIRST
      </text>
      <text x="14" y="53" fontFamily={GROTESK} fontWeight="800" fontSize="13" fill={origin.ink}>
        CRACK
      </text>
      <rect x="12" y="62" width="66" height="42" rx="2" fill={origin.label} />
      <text x="18" y="76" fontFamily={GROTESK} fontWeight="800" fontSize="10" fill={WINE}>
        {place}
      </text>
      <text x="18" y="88" fontFamily="'JetBrains Mono', monospace" fontSize="6.5" letterSpacing="0.6" fill={WINE}>
        {country}
      </text>
      <line x1="18" y1="95" x2="72" y2="95" stroke={WINE} strokeWidth="0.6" strokeDasharray="1.5 2" />
      {/* Sheen */}
      <path d="M8 18 L10 108" stroke="rgba(255,255,255,0.25)" strokeWidth="3" />
    </svg>
  );
}
