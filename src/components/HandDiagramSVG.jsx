const GEO = {
  thumb: [62, 152, 26, 118, 86, 144],
  index: [78, 114, 70, 48, 84, 98],
  middle: [100, 110, 100, 38, 104, 94],
  ring: [122, 114, 130, 48, 124, 98],
  pinky: [142, 124, 158, 72, 140, 108]
};

const MOTION_LABELS = {
  wave: 'Lambai',
  pump: 'Pompa',
  poke: 'Dorong',
  rise: 'Naik',
  circle: 'Putar',
  twist: 'Putar',
  tap: 'Tepuk',
  sweep: 'Sapu'
};

export default function HandDiagramSVG({ sign, maxSize = 150 }) {
  if (!sign) return null;
  const states = {
    thumb: sign.t < 0.5,
    index: sign.f[0] < 0.5,
    middle: sign.f[1] < 0.5,
    ring: sign.f[2] < 0.5,
    pinky: sign.f[3] < 0.5
  };
  const label = sign.motion ? MOTION_LABELS[sign.motion] || '' : '';

  return (
    <svg
      viewBox="0 0 200 200"
      width="100%"
      height="100%"
      style={{ maxWidth: maxSize, maxHeight: maxSize }}
      aria-hidden="true"
    >
      <g transform={sign.rot ? `rotate(${sign.rot} 100 98)` : undefined}>
        {Object.entries(GEO).map(([name, g]) => {
          const on = states[name];
          const tx = on ? g[2] : g[4];
          const ty = on ? g[3] : g[5];
          const stroke = on ? '#7ec4f7' : '#3a4f66';
          return (
            <g key={name}>
              <line x1={g[0]} y1={g[1]} x2={tx} y2={ty} stroke={stroke} strokeWidth="14" strokeLinecap="round" />
              <circle cx={tx} cy={ty} r="7.5" fill={on ? '#f2f7fc' : '#4e7294'} />
            </g>
          );
        })}
        <rect x="58" y="108" width="84" height="68" rx="24" fill="#0d1d30" stroke="#4e7294" strokeWidth="2" />
      </g>
      {label && (
        <text x="100" y="194" fontSize="14" fill="#7ec4f7" textAnchor="middle" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight="600">
          {label}
        </text>
      )}
    </svg>
  );
}
