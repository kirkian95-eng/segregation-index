import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * Fetch and cache rankings from /data/msa_rankings.json or /data/city_rankings.json.
 * @param {'msa'|'city'} mode
 */
export function useMSARankings(mode = 'msa') {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setLoading(true);
    setError(null);

    const url = mode === 'city'
      ? '/data/city_rankings.json'
      : '/data/msa_rankings.json';

    async function load() {
      try {
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
        const json = await resp.json();
        if (!cancelled) {
          setData(json);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      }
    }

    load();
    return () => { cancelled = true; };
  }, [mode]);

  return { data, loading, error };
}

/**
 * Fetch and cache per-entity tract GeoJSON.
 * MSA mode:  /data/tracts/{code}.json
 * City mode: /data/tracts/place_{code}.json
 * Caches results in a ref so repeated selections don't re-fetch.
 */
export function useTractData(code, mode = 'msa') {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const cacheRef = useRef({});

  const fetchTracts = useCallback(async (code, mode) => {
    if (!code) {
      setData(null);
      setLoading(false);
      setError(null);
      return;
    }

    const cacheKey = `${mode}:${code}`;

    // Check cache first
    if (cacheRef.current[cacheKey]) {
      setData(cacheRef.current[cacheKey]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const url = mode === 'city'
      ? `/data/tracts/place_${code}.json`
      : `/data/tracts/${code}.json`;

    try {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`);
      const geojson = await resp.json();
      cacheRef.current[cacheKey] = geojson;
      setData(geojson);
      setLoading(false);
    } catch (err) {
      setError(err.message);
      setData(null);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTracts(code, mode);
  }, [code, mode, fetchTracts]);

  return { data, loading, error };
}
