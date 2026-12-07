/** The finished drink in the visitor's chosen mug, with steam and an optional bean logo. */
export default function Mug({ color, ink, logo, top }: { color: string; ink: string; logo: boolean; top: string }) {
  return (
    <svg className="mug" viewBox="0 0 240 240" aria-label="Your mug">
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          className="mug__steam"
          style={{ animationDelay: `${i * 0.6}s` }}
          d={`M${88 + i * 24} 62 q-10 -16 0 -30 q10 -14 0 -28`}
          stroke="rgba(42,10,18,0.25)"
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
        />
      ))}
      <path d="M170 104 q42 0 42 36 q0 36 -46 38" stroke={color} strokeWidth="18" fill="none" strokeLinecap="round" />
      <path d="M46 76 H178 V176 Q178 214 140 214 H84 Q46 214 46 176 Z" fill={color} />
      {/* The drink's top layer */}
      <ellipse cx="112" cy="76" rx="66" ry="14" fill={top} />
      <ellipse cx="112" cy="76" rx="66" ry="14" fill="none" stroke={color} strokeWidth="6" />
      <ellipse cx="96" cy="74" rx="16" ry="4" fill="rgba(255,255,255,0.35)" />
      {logo && (
        <g transform="translate(112 146)">
          <circle r="26" fill="none" stroke={ink} strokeWidth="5" />
          <g transform="rotate(-28)">
            <ellipse rx="11" ry="16" fill={ink} />
            <path d="M0 -13 C-5 -4 5 4 0 13" stroke={color} strokeWidth="3" fill="none" />
          </g>
        </g>
      )}
      <rect x="54" y="90" width="8" height="70" rx="4" fill="rgba(255,255,255,0.22)" />
    </svg>
  );
}
