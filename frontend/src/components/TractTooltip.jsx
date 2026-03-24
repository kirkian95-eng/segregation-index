import { racialGroupColors, racialGroupLabels, formatNumber, formatPct } from '../utils/colorScale';

const GROUPS = ['white', 'black', 'hispanic', 'asian', 'other'];

export default function TractTooltip({ x, y, properties }) {
  if (!properties) return null;

  const p = properties;
  const pop = Number(p.pop_total) || 0;
  const divergence = Number(p.local_divergence);

  const groupPcts = GROUPS.map((g) => ({
    key: g,
    label: racialGroupLabels[g],
    color: racialGroupColors[g],
    pct: Number(p[`pct_${g}`]) || 0,
  }));

  // Find dominant group
  const dominant = [...groupPcts].sort((a, b) => b.pct - a.pct)[0];

  return (
    <div
      className="absolute z-40 pointer-events-none"
      style={{
        left: x + 14,
        top: y - 14,
        transform: x > window.innerWidth - 300 ? 'translateX(-110%)' : undefined,
      }}
    >
      <div className="bg-white rounded-lg shadow-xl border border-slate-200 px-3.5 py-2.5 min-w-[200px]">
        {/* GEOID */}
        <p className="text-slate-400 text-[10px] font-mono tracking-wide mb-1">
          TRACT {p.geoid || p.GEOID || '—'}
        </p>

        {/* Key metrics */}
        <div className="flex items-baseline gap-3 mb-2">
          <div>
            <span className="font-mono text-base font-semibold text-slate-800">
              {divergence.toFixed(3)}
            </span>
            <span className="text-slate-400 text-[10px] ml-1">divergence</span>
          </div>
          <div>
            <span className="font-mono text-sm text-slate-600">
              {formatNumber(pop)}
            </span>
            <span className="text-slate-400 text-[10px] ml-1">pop.</span>
          </div>
        </div>

        {/* Stacked bar */}
        <div className="flex h-2.5 rounded-full overflow-hidden mb-1.5">
          {groupPcts.map(
            (g) =>
              g.pct > 0.005 && (
                <div
                  key={g.key}
                  style={{
                    width: `${g.pct * 100}%`,
                    backgroundColor: g.color,
                  }}
                  title={`${g.label}: ${formatPct(g.pct)}`}
                />
              )
          )}
        </div>

        {/* Dominant group label */}
        <p className="text-slate-500 text-[10px]">
          <span
            className="inline-block w-1.5 h-1.5 rounded-full mr-1"
            style={{ backgroundColor: dominant.color }}
          />
          {dominant.label} {formatPct(dominant.pct)}
        </p>
      </div>
    </div>
  );
}
