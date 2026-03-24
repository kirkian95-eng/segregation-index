import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import MapGL, { Source, Layer, NavigationControl } from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';

import { useTractData } from '../hooks/useMSAData';
import TractTooltip from './TractTooltip';
import Legend from './Legend';
import MSASelector from './MSASelector';
import {
  divergenceColorExpression,
  groupConcentrationExpression,
  theilHColorExpression,
  circleRadiusExpression,
  racialGroupColors,
  racialGroupLabels,
} from '../utils/colorScale';

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';

const INITIAL_VIEW = {
  longitude: -98.5,
  latitude: 39.5,
  zoom: 3.8,
};

export default function Map({ rankings, selectedMSA, onSelectMSA, onClearSelection, viewMode = 'msa' }) {
  const mapRef = useRef(null);
  const [hoverInfo, setHoverInfo] = useState(null);
  const [viewState, setViewState] = useState(INITIAL_VIEW);
  const [colorMode, setColorMode] = useState('divergence'); // 'divergence' | 'white' | 'black' | 'asian' | 'hispanic' | 'other'

  const entityCode = viewMode === 'city'
    ? (selectedMSA?.place_geoid || null)
    : (selectedMSA?.cbsa_code || null);
  const { data: tractData, loading: tractLoading, error: tractError } = useTractData(entityCode, viewMode);

  // Build GeoJSON for national centroids (MSA or city)
  const msaCentroidsGeoJSON = useMemo(() => {
    if (!rankings) return null;

    const features = rankings
      .filter((m) => m.lat != null && m.lng != null)
      .map((m) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [m.lng, m.lat],
        },
        properties: {
          entity_code: viewMode === 'city' ? m.place_geoid : m.cbsa_code,
          entity_name: viewMode === 'city' ? `${m.place_name}, ${m.state_abbr}` : m.cbsa_name,
          theil_h: m.theil_h,
          pop_total: m.pop_total,
          rank: m.rank,
        },
      }));

    return { type: 'FeatureCollection', features };
  }, [rankings, viewMode]);

  const hasCentroids = msaCentroidsGeoJSON && msaCentroidsGeoJSON.features.length > 0;

  // Reset color mode when MSA changes
  useEffect(() => {
    setColorMode('divergence');
  }, [selectedMSA]);

  // Fly to MSA when selected
  useEffect(() => {
    if (!selectedMSA || !mapRef.current) return;

    // If the MSA has lat/lng, fly there
    if (selectedMSA.lat != null && selectedMSA.lng != null) {
      mapRef.current.flyTo({
        center: [selectedMSA.lng, selectedMSA.lat],
        zoom: 9.5,
        duration: 1800,
      });
    }
  }, [selectedMSA]);

  // Fly to tract bounding box once tract data loads
  useEffect(() => {
    if (!tractData || !mapRef.current) return;

    const coords = [];
    for (const feature of tractData.features) {
      const geom = feature.geometry;
      if (!geom) continue;

      const extractCoords = (c) => {
        if (typeof c[0] === 'number') {
          coords.push(c);
        } else {
          for (const sub of c) extractCoords(sub);
        }
      };
      extractCoords(geom.coordinates);
    }

    if (coords.length === 0) return;

    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
    for (const [lng, lat] of coords) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }

    mapRef.current.fitBounds(
      [[minLng, minLat], [maxLng, maxLat]],
      { padding: 60, duration: 1800 }
    );
  }, [tractData]);

  // Fly back to national on clear
  useEffect(() => {
    if (!selectedMSA && mapRef.current) {
      mapRef.current.flyTo({
        center: [INITIAL_VIEW.longitude, INITIAL_VIEW.latitude],
        zoom: INITIAL_VIEW.zoom,
        duration: 1200,
      });
    }
  }, [selectedMSA]);

  // Click centroid
  const handleClick = useCallback(
    (e) => {
      if (!rankings) return;

      const features = e.features;
      if (features && features.length > 0) {
        const f = features[0];
        if (f.layer?.id === 'msa-centroids-circle') {
          const code = f.properties.entity_code;
          const codeKey = viewMode === 'city' ? 'place_geoid' : 'cbsa_code';
          const msa = rankings.find((m) => String(m[codeKey]) === String(code));
          if (msa) onSelectMSA(msa);
        }
      }
    },
    [rankings, onSelectMSA, viewMode]
  );

  // Hover for tooltips
  const handleMouseMove = useCallback((e) => {
    const features = e.features;
    if (features && features.length > 0) {
      const f = features[0];
      setHoverInfo({
        x: e.point.x,
        y: e.point.y,
        properties: f.properties,
        layer: f.layer.id,
      });
    } else {
      setHoverInfo(null);
    }
  }, []);

  const handleMouseLeave = useCallback(() => {
    setHoverInfo(null);
  }, []);

  const interactiveLayerIds = useMemo(() => {
    const ids = [];
    if (hasCentroids && !selectedMSA) ids.push('msa-centroids-circle');
    if (selectedMSA && tractData) ids.push('tract-fill');
    return ids;
  }, [hasCentroids, selectedMSA, tractData]);

  return (
    <div className="w-full h-full relative">
      <MapGL
        ref={mapRef}
        {...viewState}
        onMove={(e) => setViewState(e.viewState)}
        mapStyle={MAP_STYLE}
        onClick={handleClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        interactiveLayerIds={interactiveLayerIds}
        cursor={hoverInfo ? 'pointer' : 'grab'}
        attributionControl={true}
      >
        <NavigationControl position="top-right" />

        {/* National view: MSA centroids */}
        {hasCentroids && !selectedMSA && (
          <Source id="msa-centroids" type="geojson" data={msaCentroidsGeoJSON}>
            <Layer
              id="msa-centroids-circle"
              type="circle"
              paint={{
                'circle-radius': circleRadiusExpression(),
                'circle-color': theilHColorExpression(),
                'circle-opacity': 0.8,
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 1,
              }}
            />
          </Source>
        )}

        {/* MSA view: tract polygons */}
        {selectedMSA && tractData && (
          <Source id="tracts" type="geojson" data={tractData}>
            <Layer
              id="tract-fill"
              type="fill"
              paint={{
                'fill-color': colorMode === 'divergence'
                  ? divergenceColorExpression()
                  : groupConcentrationExpression(colorMode),
                'fill-opacity': [
                  'case',
                  ['<', ['get', 'pop_total'], 25], 0.08,
                  0.75,
                ],
              }}
            />
            <Layer
              id="tract-border"
              type="line"
              paint={{
                'line-color': '#94a3b8',
                'line-width': 0.3,
              }}
            />
          </Source>
        )}
      </MapGL>

      {/* Prompt when no MSA selected and no centroids */}
      {!selectedMSA && !hasCentroids && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-white/90 backdrop-blur-sm rounded-lg px-8 py-6 shadow-lg text-center max-w-sm">
            <p className="font-serif text-xl text-slate-800 mb-2">
              Select a {viewMode === 'city' ? 'city' : 'metro area'}
            </p>
            <p className="text-slate-500 text-sm">
              Choose from the ranking table to explore tract-level segregation patterns.
            </p>
          </div>
        </div>
      )}

      {/* Loading spinner for tract data */}
      {selectedMSA && tractLoading && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="bg-white/90 backdrop-blur-sm rounded-lg px-8 py-6 shadow-lg text-center">
            <div className="animate-spin w-8 h-8 border-2 border-slate-300 border-t-seg-accent rounded-full mx-auto mb-3" />
            <p className="text-slate-600 text-sm">Loading tract data...</p>
          </div>
        </div>
      )}

      {/* Error loading tract data */}
      {selectedMSA && tractError && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20">
          <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2 shadow">
            <p className="text-red-700 text-sm">
              Could not load tract data for this MSA.
            </p>
          </div>
        </div>
      )}

      {/* MSA info panel + back button */}
      {selectedMSA && (
        <MSASelector msa={selectedMSA} onBack={onClearSelection} viewMode={viewMode} />
      )}

      {/* Color mode toggle */}
      {selectedMSA && tractData && (
        <div className="absolute top-14 right-12 z-20">
          <div className="bg-white/95 backdrop-blur-sm rounded-lg shadow-lg border border-slate-200 p-1.5">
            <p className="text-[9px] text-slate-400 uppercase tracking-wider px-1 mb-1">Color by</p>
            <div className="flex flex-col gap-0.5">
              <button
                onClick={() => setColorMode('divergence')}
                className={`text-left text-[11px] px-2 py-1 rounded transition-colors ${
                  colorMode === 'divergence'
                    ? 'bg-slate-800 text-white font-medium'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Segregation
              </button>
              {['white', 'black', 'hispanic', 'asian', 'other'].map((g) => (
                <button
                  key={g}
                  onClick={() => setColorMode(g)}
                  className={`text-left text-[11px] px-2 py-1 rounded transition-colors flex items-center gap-1.5 ${
                    colorMode === g
                      ? 'bg-slate-800 text-white font-medium'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span
                    className="inline-block w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: racialGroupColors[g] }}
                  />
                  % {racialGroupLabels[g]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Legend */}
      {selectedMSA && tractData && <Legend colorMode={colorMode} />}

      {/* Hover tooltip */}
      {hoverInfo && hoverInfo.layer === 'tract-fill' && (
        <TractTooltip x={hoverInfo.x} y={hoverInfo.y} properties={hoverInfo.properties} />
      )}

      {/* National centroid tooltip */}
      {hoverInfo && hoverInfo.layer === 'msa-centroids-circle' && (
        <div
          className="absolute z-30 pointer-events-none bg-white rounded-lg shadow-lg px-3 py-2 text-sm border border-slate-200"
          style={{ left: hoverInfo.x + 12, top: hoverInfo.y - 12 }}
        >
          <p className="font-semibold text-slate-800 text-xs">
            {hoverInfo.properties.entity_name}
          </p>
          <p className="text-slate-500 text-xs">
            <span className="font-mono">{Number(hoverInfo.properties.theil_h).toFixed(3)}</span>
            {' '}Theil&rsquo;s H &middot; Rank #{hoverInfo.properties.rank}
          </p>
        </div>
      )}
    </div>
  );
}
