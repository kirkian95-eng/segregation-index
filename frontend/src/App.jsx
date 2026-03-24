import { useState } from 'react';
import Map from './components/Map';
import MSARankingTable from './components/MSARankingTable';
import MethodologyPanel from './components/MethodologyPanel';
import { useMSARankings } from './hooks/useMSAData';

export default function App() {
  const [viewMode, setViewMode] = useState('msa'); // 'msa' | 'city'
  const [selectedMSA, setSelectedMSA] = useState(null);
  const { data: rankings, loading, error } = useMSARankings(viewMode);

  const handleSelectMSA = (msa) => {
    setSelectedMSA(msa);
  };

  const handleClearSelection = () => {
    setSelectedMSA(null);
  };

  const handleModeChange = (mode) => {
    if (mode === viewMode) return;
    setViewMode(mode);
    setSelectedMSA(null);
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Header */}
      <header className="bg-seg-bg text-white px-6 py-4 flex-shrink-0 border-b border-seg-border">
        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-4">
            <h1 className="font-serif text-2xl md:text-3xl tracking-tight">
              The Segregation Index
            </h1>
            <p className="text-seg-muted text-sm md:text-base hidden sm:block">
              Measuring residential segregation across U.S. {viewMode === 'msa' ? 'metro areas' : 'cities'}
            </p>
          </div>

          {/* Mode toggle */}
          <div className="flex items-center bg-slate-800 rounded-full p-0.5 border border-slate-600/50">
            <button
              onClick={() => handleModeChange('msa')}
              className={`text-xs px-3 py-1 rounded-full transition-colors whitespace-nowrap ${
                viewMode === 'msa'
                  ? 'bg-slate-600 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Metro Areas
            </button>
            <button
              onClick={() => handleModeChange('city')}
              className={`text-xs px-3 py-1 rounded-full transition-colors whitespace-nowrap ${
                viewMode === 'city'
                  ? 'bg-slate-600 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Cities
            </button>
          </div>
        </div>
      </header>

      {/* Main content: sidebar + map */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-[350px] flex-shrink-0 bg-seg-bg flex flex-col overflow-hidden border-r border-seg-border">
          {loading && (
            <div className="flex items-center justify-center h-full text-seg-muted">
              <div className="text-center">
                <div className="animate-spin w-8 h-8 border-2 border-seg-muted border-t-seg-accent rounded-full mx-auto mb-3" />
                <p className="text-sm">Loading {viewMode === 'msa' ? 'metro' : 'city'} data...</p>
              </div>
            </div>
          )}
          {error && (
            <div className="p-6 text-center">
              <p className="text-red-400 text-sm mb-2">Failed to load data</p>
              <p className="text-seg-muted text-xs">{error}</p>
            </div>
          )}
          {rankings && (
            <MSARankingTable
              rankings={rankings}
              selectedMSA={selectedMSA}
              onSelectMSA={handleSelectMSA}
              viewMode={viewMode}
            />
          )}
        </aside>

        {/* Map + methodology */}
        <main className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 relative">
            <Map
              rankings={rankings}
              selectedMSA={selectedMSA}
              onSelectMSA={handleSelectMSA}
              onClearSelection={handleClearSelection}
              viewMode={viewMode}
            />
          </div>

          {/* Methodology accordion at bottom */}
          <MethodologyPanel />
        </main>
      </div>
    </div>
  );
}
