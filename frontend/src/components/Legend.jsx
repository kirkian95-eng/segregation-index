import { useMemo } from 'react';
import {
  divergenceToColor,
  racialGroupLabels,
  racialGroupColors,
  groupConcentrationGradient,
} from '../utils/colorScale';

const STEPS = 60;

export default function Legend({ colorMode = 'divergence' }) {
  const divergenceGradient = useMemo(() => {
    const stops = [];
    for (let i = 0; i <= STEPS; i++) {
      const d = -0.3 + (i / STEPS) * 1.3;
      stops.push(divergenceToColor(d));
    }
    return `linear-gradient(to right, ${stops.join(', ')})`;
  }, []);

  if (colorMode !== 'divergence') {
    const label = racialGroupLabels[colorMode];
    const gradient = groupConcentrationGradient(colorMode);

    return (
      <div className="absolute bottom-6 right-4 z-20">
        <div className="bg-white/95 backdrop-blur-sm rounded-lg shadow-lg border border-slate-200 px-4 py-3">
          <div className="flex justify-between text-[10px] text-slate-500 mb-1">
            <span>0%</span>
            <span>100%</span>
          </div>
          <div
            className="h-3 rounded-sm"
            style={{ background: gradient, width: '220px' }}
          />
          <p className="text-[9px] text-slate-400 mt-1.5 text-center">
            <span
              className="inline-block w-1.5 h-1.5 rounded-full mr-1"
              style={{ backgroundColor: racialGroupColors[colorMode] }}
            />
            % {label} Population
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute bottom-6 right-4 z-20">
      <div className="bg-white/95 backdrop-blur-sm rounded-lg shadow-lg border border-slate-200 px-4 py-3">
        <div className="flex justify-between text-[10px] text-slate-500 mb-1">
          <span>More diverse than metro</span>
          <span>More segregated</span>
        </div>
        <div
          className="h-3 rounded-sm"
          style={{ background: divergenceGradient, width: '220px' }}
        />
        <div className="flex justify-between text-[9px] text-slate-400 font-mono mt-0.5">
          <span>-0.3</span>
          <span>0.0</span>
          <span>0.5</span>
          <span>1.0</span>
        </div>
        <p className="text-[9px] text-slate-400 mt-1 text-center">Local Divergence Score</p>
      </div>
    </div>
  );
}
