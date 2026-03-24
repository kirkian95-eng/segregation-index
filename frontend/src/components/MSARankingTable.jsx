import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { FixedSizeList as List } from 'react-window';
import {
  theilHToColor,
  formatNumber,
  formatH,
  racialGroupColors,
} from '../utils/colorScale';

const SORT_OPTIONS = [
  { key: 'theil_h', label: 'Segregation (H)', desc: true },
  { key: 'pop_total', label: 'Population', desc: true },
  { key: 'metro_entropy', label: 'Diversity (E)', desc: true },
  { key: 'pct_white', label: '% White', desc: true },
  { key: 'pct_black', label: '% Black', desc: true },
  { key: 'pct_hispanic', label: '% Hispanic', desc: true },
  { key: 'pct_asian', label: '% Asian', desc: true },
];

const ROW_HEIGHT = 56;
const DEFAULT_LIMIT = 50;

export default function MSARankingTable({ rankings, selectedMSA, onSelectMSA, viewMode = 'msa' }) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('theil_h');
  const [sortDesc, setSortDesc] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const listRef = useRef(null);
  const searchTimerRef = useRef(null);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Debounced search
  const handleSearchChange = useCallback((e) => {
    const val = e.target.value;
    setSearch(val);
    clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setDebouncedSearch(val);
    }, 200);
  }, []);

  // Filter and sort
  const filtered = useMemo(() => {
    let items = [...rankings];

    // Filter by search
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.trim().toLowerCase();
      items = items.filter((m) => {
        const name = viewMode === 'city'
          ? `${m.place_name}, ${m.state_abbr}`
          : m.cbsa_name;
        return name.toLowerCase().includes(q);
      });
    }

    // Sort
    items.sort((a, b) => {
      const av = a[sortKey] ?? 0;
      const bv = b[sortKey] ?? 0;
      return sortDesc ? bv - av : av - bv;
    });

    // Limit
    if (!showAll && !debouncedSearch.trim()) {
      items = items.slice(0, DEFAULT_LIMIT);
    }

    return items;
  }, [rankings, debouncedSearch, sortKey, sortDesc, showAll, viewMode]);

  // Scroll to selected MSA
  useEffect(() => {
    if (selectedMSA && listRef.current) {
      const codeKey = viewMode === 'city' ? 'place_geoid' : 'cbsa_code';
      const idx = filtered.findIndex((m) => m[codeKey] === selectedMSA[codeKey]);
      if (idx >= 0) {
        listRef.current.scrollToItem(idx, 'smart');
      }
    }
  }, [selectedMSA, filtered]);

  const handleSort = useCallback(
    (key) => {
      if (sortKey === key) {
        setSortDesc((d) => !d);
      } else {
        setSortKey(key);
        const opt = SORT_OPTIONS.find((o) => o.key === key);
        setSortDesc(opt?.desc ?? true);
      }
    },
    [sortKey]
  );

  // Max H for bar scaling
  const maxH = useMemo(() => {
    return Math.max(...rankings.map((m) => m.theil_h), 0.01);
  }, [rankings]);

  const Row = useCallback(
    ({ index, style }) => {
      const msa = filtered[index];
      if (!msa) return null;

      const codeKey = viewMode === 'city' ? 'place_geoid' : 'cbsa_code';
      const isSelected = selectedMSA?.[codeKey] === msa[codeKey];
      const barWidth = (msa.theil_h / maxH) * 100;

      // Truncate name for display
      const fullName = viewMode === 'city'
        ? `${msa.place_name}, ${msa.state_abbr}`
        : msa.cbsa_name;
      const displayName = fullName.length > 32
        ? fullName.slice(0, 30) + '...'
        : fullName;

      return (
        <div
          style={style}
          className={`flex items-center px-3 gap-2 cursor-pointer border-b border-seg-border/50 transition-colors duration-150 ${
            isSelected
              ? 'bg-seg-accent/20 border-l-2 border-l-seg-accent'
              : 'hover:bg-slate-800/60 border-l-2 border-l-transparent'
          }`}
          onClick={() => onSelectMSA(msa)}
          title={fullName}
        >
          {/* Rank */}
          <span className="font-mono text-xs text-seg-muted w-7 flex-shrink-0 text-right">
            {msa.rank}
          </span>

          {/* Name + H bar */}
          <div className="flex-1 min-w-0">
            <p className="text-white text-sm truncate leading-tight">{displayName}</p>
            <div className="flex items-center gap-2 mt-0.5">
              {/* H bar */}
              <div className="flex-1 h-1.5 bg-slate-700/50 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${barWidth}%`,
                    backgroundColor: theilHToColor(msa.theil_h),
                  }}
                />
              </div>
              {/* H value */}
              <span className="font-mono text-xs text-seg-accent-light flex-shrink-0 w-10 text-right">
                {formatH(msa.theil_h)}
              </span>
            </div>
          </div>

          {/* Racial composition mini-bar */}
          <div className="w-8 h-7 flex flex-col rounded overflow-hidden flex-shrink-0" title="Racial composition">
            {['white', 'black', 'hispanic', 'asian', 'other'].map((group) => {
              const pct = msa[`pct_${group}`] || 0;
              if (pct < 0.01) return null;
              return (
                <div
                  key={group}
                  style={{
                    height: `${pct * 100}%`,
                    backgroundColor: racialGroupColors[group],
                  }}
                />
              );
            })}
          </div>

          {/* Population */}
          <span className="font-mono text-xs text-seg-muted w-14 flex-shrink-0 text-right hidden lg:block">
            {msa.pop_total >= 1000000
              ? `${(msa.pop_total / 1000000).toFixed(1)}M`
              : `${Math.round(msa.pop_total / 1000)}K`}
          </span>
        </div>
      );
    },
    [filtered, selectedMSA, maxH, onSelectMSA, viewMode]
  );

  return (
    <div className="flex flex-col h-full">
      {/* Search + sort controls */}
      <div className="p-3 border-b border-seg-border flex-shrink-0">
        {/* Search */}
        <div className="relative mb-2">
          <input
            type="text"
            value={search}
            onChange={handleSearchChange}
            placeholder={viewMode === 'city' ? 'Search cities...' : 'Search metro areas...'}
            className="w-full bg-seg-surface text-white text-sm rounded-md px-3 py-2 pl-8 border border-seg-border focus:border-seg-accent focus:outline-none placeholder-slate-500 transition-colors"
          />
          <svg
            className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>

        {/* Sort */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-seg-muted text-xs">Sort:</span>
          {SORT_OPTIONS.slice(0, 3).map((opt) => (
            <button
              key={opt.key}
              onClick={() => handleSort(opt.key)}
              className={`text-xs px-2 py-0.5 rounded transition-colors ${
                sortKey === opt.key
                  ? 'bg-seg-accent text-white'
                  : 'bg-seg-surface text-seg-muted hover:text-white'
              }`}
            >
              {opt.label}
              {sortKey === opt.key && (
                <span className="ml-0.5">{sortDesc ? '\u2193' : '\u2191'}</span>
              )}
            </button>
          ))}
          {/* Dropdown for rest */}
          <select
            value={SORT_OPTIONS.slice(3).some((o) => o.key === sortKey) ? sortKey : ''}
            onChange={(e) => {
              if (e.target.value) handleSort(e.target.value);
            }}
            className="text-xs bg-seg-surface text-seg-muted rounded px-1.5 py-0.5 border border-seg-border"
          >
            <option value="">More...</option>
            {SORT_OPTIONS.slice(3).map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Header row */}
      <div className="flex items-center px-3 py-1.5 text-xs text-seg-muted border-b border-seg-border/50 flex-shrink-0">
        <span className="w-7 text-right flex-shrink-0">#</span>
        <span className="flex-1 pl-2">{viewMode === 'city' ? 'City' : 'Metro Area'}</span>
        <span className="w-8 flex-shrink-0" />
        <span className="w-14 text-right flex-shrink-0 hidden lg:block">Pop.</span>
      </div>

      {/* Virtualized list */}
      <div className="flex-1 dark-scrollbar">
        <AutoSizedList
          ref={listRef}
          itemCount={filtered.length}
          itemSize={ROW_HEIGHT}
          Row={Row}
        />
      </div>

      {/* Show all / count */}
      <div className="px-3 py-2 border-t border-seg-border flex-shrink-0 flex items-center justify-between">
        <span className="text-xs text-seg-muted">
          {filtered.length} of {rankings.length} {viewMode === 'city' ? 'cities' : 'metros'}
        </span>
        {!debouncedSearch.trim() && (
          <button
            onClick={() => setShowAll((s) => !s)}
            className="text-xs text-seg-accent hover:text-seg-accent-light transition-colors"
          >
            {showAll ? 'Show top 50' : 'Show all'}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Wrapper that measures its container to pass height to react-window.
 */
import React from 'react';

const AutoSizedList = React.forwardRef(function AutoSizedList(
  { itemCount, itemSize, Row },
  ref
) {
  const containerRef = useRef(null);
  const [height, setHeight] = useState(400);

  useEffect(() => {
    if (!containerRef.current) return;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setHeight(entry.contentRect.height);
      }
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="h-full">
      <List
        ref={ref}
        height={height}
        itemCount={itemCount}
        itemSize={itemSize}
        width="100%"
        overscanCount={5}
      >
        {Row}
      </List>
    </div>
  );
});
