// Semi-transparent guide drawn over the camera: the rule-of-thirds grid plus an outline of what belongs in the frame.
// viewBox is 160×90 (landscape); the parent stretches it over the live picture.
const OUTLINES = {
  facade: (
    <g>
      <path d="M38 78 V44 L80 20 L122 44 V78 Z" />
      <path d="M30 48 L80 18 L130 48" />
      <rect x="72" y="56" width="16" height="22" />
      <rect x="48" y="52" width="14" height="12" /><rect x="98" y="52" width="14" height="12" />
      <line x1="10" y1="78" x2="150" y2="78" className="ground" />
    </g>
  ),
  room: (
    <g>
      <path d="M80 8 V74" /><path d="M80 8 L8 0 M80 8 L152 0" /><path d="M80 74 L4 90 M80 74 L156 90" />
      <rect x="100" y="20" width="26" height="30" className="soft" />
    </g>
  ),
  kitchen: (
    <g>
      <path d="M20 52 H140 V82 H20 Z" /><path d="M20 58 H140" />
      <rect x="62" y="46" width="30" height="6" className="soft" />
      <path d="M26 14 H134 V34 H26 Z" className="soft" />
    </g>
  ),
  bath: (
    <g>
      <rect x="22" y="44" width="64" height="30" rx="8" /><ellipse cx="118" cy="66" rx="12" ry="9" />
      <rect x="108" y="40" width="20" height="16" rx="3" /><rect x="98" y="14" width="40" height="18" className="soft" />
    </g>
  ),
  window: (
    <g>
      <rect x="34" y="12" width="92" height="62" /><path d="M80 12 V74 M34 43 H126" className="soft" />
    </g>
  ),
  plot: (
    <g>
      <line x1="0" y1="60" x2="160" y2="60" className="ground" />
      <path d="M6 88 L56 62 M154 88 L104 62" /><path d="M56 62 H104" className="soft" />
    </g>
  ),
  door: (
    <g>
      <rect x="60" y="10" width="40" height="72" rx="2" /><circle cx="93" cy="48" r="2.5" />
    </g>
  ),
}

function ShotOutline({ outline }) {
  return (
    <svg className="crm-shot__guide" viewBox="0 0 160 90" preserveAspectRatio="none" aria-hidden="true">
      <g className="grid">
        <line x1="53.3" y1="0" x2="53.3" y2="90" /><line x1="106.6" y1="0" x2="106.6" y2="90" />
        <line x1="0" y1="30" x2="160" y2="30" /><line x1="0" y1="60" x2="160" y2="60" />
      </g>
      <g className="shape">{OUTLINES[outline] || null}</g>
    </svg>
  )
}

export default ShotOutline
