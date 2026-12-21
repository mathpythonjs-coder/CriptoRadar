interface FearGreedGaugeProps {
  value: number | null;
  label: string | null;
  size?: number;
}

const SEGMENTS = [
  { from: 0, to: 25, color: '#F6465D' },
  { from: 25, to: 45, color: '#F7931A' },
  { from: 45, to: 55, color: '#F0B90B' },
  { from: 55, to: 75, color: '#9BCB3C' },
  { from: 75, to: 100, color: '#0ECB81' },
];

/** Converte 0..100 em ponto do semicírculo (180° → 0°) */
function point(value: number, r: number, cx: number, cy: number) {
  const angle = Math.PI * (1 - value / 100);
  return { x: cx + r * Math.cos(angle), y: cy - r * Math.sin(angle) };
}

function arc(from: number, to: number, r: number, cx: number, cy: number) {
  const a = point(from, r, cx, cy);
  const b = point(to, r, cx, cy);
  return `M ${a.x} ${a.y} A ${r} ${r} 0 0 1 ${b.x} ${b.y}`;
}

export function colorForFearGreed(value: number): string {
  return SEGMENTS.find((s) => value >= s.from && value <= s.to)?.color ?? '#F0B90B';
}

export function FearGreedGauge({ value, label, size = 150 }: FearGreedGaugeProps) {
  const width = size;
  const height = size * 0.62;
  const cx = width / 2;
  const cy = height - 6;
  const r = width / 2 - 10;
  const needle = value == null ? null : point(Math.min(100, Math.max(0, value)), r, cx, cy);

  return (
    <div className="flex flex-col items-center">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Medo e ganância: ${value ?? 'carregando'}`}>
        {SEGMENTS.map((s) => (
          <path
            key={s.from}
            d={arc(s.from + 0.8, s.to - 0.8, r, cx, cy)}
            stroke={s.color}
            strokeWidth={9}
            strokeLinecap="round"
            fill="none"
            opacity={value == null || (value >= s.from && value <= s.to) ? 1 : 0.35}
          />
        ))}
        {needle && (
          <>
            <circle cx={needle.x} cy={needle.y} r={7} fill="#0B0E11" />
            <circle cx={needle.x} cy={needle.y} r={5} fill="#EAECEF" />
          </>
        )}
        <text x={cx} y={cy - 14} textAnchor="middle" className="fill-text" style={{ fontSize: size * 0.2, fontWeight: 700 }}>
          {value ?? '—'}
        </text>
      </svg>
      <span
        className="-mt-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-bg"
        style={{ backgroundColor: value == null ? '#848E9C' : colorForFearGreed(value) }}
      >
        {label ?? 'Carregando'}
      </span>
    </div>
  );
}
