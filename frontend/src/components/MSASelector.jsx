import {
  formatNumber,
  formatH,
  formatPct,
  racialGroupColors,
  racialGroupLabels,
} from '../utils/colorScale';

const GROUPS = ['white', 'black', 'hispanic', 'asian', 'other'];

export default function MSASelector({ msa, onBack, viewMode = 'msa' }) {
  if (!msa) return null;

  return (
    <div className="absolute top-4 left-4 z-20">
      <div className="bg-white/95 backdrop-blur-sm rounded-lg shadow-lg border border-slate-200 p-4 max-w-[280px]">
        {/* Back button */}
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-seg-accent transition-colors mb-2 group"
        >
          <svg
            className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 19l-7-7 7-7"
            />
          </svg>
          Back to national view
        </button>

        {/* Entity Name */}
        <h3 className="font-serif text-lg text-slate-800 leading-tight mb-1">
          {viewMode === 'city' ? `${msa.place_name}, ${msa.state_abbr}` : msa.cbsa_name}
        </h3>

        {/* Key stats */}
        <div className="flex items-baseline gap-4 mb-3">
          <div>
            <span className="font-mono text-xl font-semibold text-seg-accent">
              {formatH(msa.theil_h)}
            </span>
            <span className="text-slate-400 text-[10px] ml-1 block">
              Theil&rsquo;s H
            </span>
          </div>
          <div>
            <span className="font-mono text-sm text-slate-600">
              {formatNumber(msa.pop_total)}
            </span>
            <span className="text-slate-400 text-[10px] ml-1 block">Population</span>
          </div>
          <div>
            <span className="font-mono text-sm text-slate-600">
              #{msa.rank}
            </span>
            <span className="text-slate-400 text-[10px] ml-1 block">Rank</span>
          </div>
        </div>

        {/* Racial breakdown bars */}
        <div className="space-y-1">
          {GROUPS.map((group) => {
            const pct = msa[`pct_${group}`] || 0;
            return (
              <div key={group} className="flex items-center gap-2">
                <span className="text-[10px] text-slate-500 w-12 text-right">
                  {racialGroupLabels[group]}
                </span>
                <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct * 100}%`,
                      backgroundColor: racialGroupColors[group],
                    }}
                  />
                </div>
                <span className="font-mono text-[10px] text-slate-500 w-9 text-right">
                  {formatPct(pct)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
