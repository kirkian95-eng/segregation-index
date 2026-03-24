import os
import sys
import json
import numpy as np
import pandas as pd
from fetch_census import fetch_all_tract_data
from fetch_geometries import fetch_geometries
from compute_theil import compute_all_msas

OUTPUT_DIR = 'output'
TRACTS_DIR = os.path.join(OUTPUT_DIR, 'tracts')


class NumpyEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, (np.integer,)):
            return int(obj)
        if isinstance(obj, (np.floating,)):
            return round(float(obj), 4)
        if isinstance(obj, np.ndarray):
            return obj.tolist()
        if isinstance(obj, (np.bool_,)):
            return bool(obj)
        return super().default(obj)


def _dominant_group(row):
    groups = {
        'white': row.get('pct_white', 0),
        'black': row.get('pct_black', 0),
        'asian': row.get('pct_asian', 0),
        'hispanic': row.get('pct_hispanic', 0),
        'other': row.get('pct_other', 0),
    }
    best = max(groups, key=groups.get)
    return best, round(groups[best], 4)


def build_msa_rankings(rankings, centroids=None):
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    out_path = os.path.join(OUTPUT_DIR, 'msa_rankings.json')
    centroids = centroids or {}

    records = []
    for _, row in rankings.iterrows():
        cbsa_code = row['cbsa_code']
        lat, lng = centroids.get(cbsa_code, (None, None))
        records.append({
            'cbsa_code': cbsa_code,
            'cbsa_name': row['cbsa_name'],
            'theil_h': round(row['theil_h'], 4),
            'metro_entropy': round(row['metro_entropy'], 4),
            'pop_total': int(row['pop_total']),
            'pop_white': int(row['pop_white']),
            'pop_black': int(row['pop_black']),
            'pop_asian': int(row['pop_asian']),
            'pop_hispanic': int(row['pop_hispanic']),
            'pop_other': int(row['pop_other']),
            'pct_white': round(row['pct_white'], 4),
            'pct_black': round(row['pct_black'], 4),
            'pct_asian': round(row['pct_asian'], 4),
            'pct_hispanic': round(row['pct_hispanic'], 4),
            'pct_other': round(row['pct_other'], 4),
            'num_tracts': int(row['num_tracts']),
            'rank': int(row['rank']),
            'lat': lat,
            'lng': lng,
        })

    with open(out_path, 'w') as f:
        json.dump(records, f, cls=NumpyEncoder)
    print(f'Wrote {out_path} ({len(records)} MSAs)')


def build_tract_geojsons(rankings, msa_tract_dfs, gdf):
    """Build per-MSA GeoJSON files. Returns dict of cbsa_code -> (lat, lng) centroids."""
    os.makedirs(TRACTS_DIR, exist_ok=True)
    geo_lookup = {row['geoid']: row['geometry'] for _, row in gdf.iterrows()} if gdf is not None else {}

    pop_cols = ['pop_white', 'pop_black', 'pop_asian', 'pop_hispanic', 'pop_other']
    written = 0
    centroids = {}

    for _, msa_row in rankings.iterrows():
        cbsa_code = msa_row['cbsa_code']
        if cbsa_code not in msa_tract_dfs:
            continue

        tract_df = msa_tract_dfs[cbsa_code]
        features = []
        all_bounds = []

        for _, t in tract_df.iterrows():
            geoid = t['geoid']
            geom = geo_lookup.get(geoid)
            if geom is None:
                continue

            total = t['pop_total'] if t['pop_total'] > 0 else 1
            pcts = {f'pct_{col.replace("pop_", "")}': round(t[col] / total, 4) for col in pop_cols}
            dominant, dominant_pct = _dominant_group(pcts)

            feature = {
                'type': 'Feature',
                'geometry': json.loads(geom.to_json()) if hasattr(geom, 'to_json') else geom.__geo_interface__,
                'properties': {
                    'geoid': geoid,
                    'pop_total': int(t['pop_total']),
                    'local_divergence': round(t.get('local_divergence', 0), 4),
                    'tract_entropy': round(t.get('tract_entropy', 0), 4),
                    **pcts,
                    'dominant_group': dominant,
                    'dominant_pct': dominant_pct,
                },
            }
            features.append(feature)

            bounds = geom.bounds
            all_bounds.append(bounds)

        if not features:
            continue

        bounds_arr = np.array(all_bounds)
        bbox = [
            round(float(bounds_arr[:, 0].min()), 4),
            round(float(bounds_arr[:, 1].min()), 4),
            round(float(bounds_arr[:, 2].max()), 4),
            round(float(bounds_arr[:, 3].max()), 4),
        ]

        # Compute centroid from bounding box
        centroids[cbsa_code] = (
            round((bbox[1] + bbox[3]) / 2, 4),
            round((bbox[0] + bbox[2]) / 2, 4),
        )

        collection = {
            'type': 'FeatureCollection',
            'properties': {
                'cbsa_code': cbsa_code,
                'cbsa_name': msa_row['cbsa_name'],
                'theil_h': round(msa_row['theil_h'], 4),
                'metro_entropy': round(msa_row['metro_entropy'], 4),
                'bbox': bbox,
            },
            'features': features,
        }

        out_path = os.path.join(TRACTS_DIR, f'{cbsa_code}.json')
        with open(out_path, 'w') as f:
            json.dump(collection, f, cls=NumpyEncoder)
        written += 1

    print(f'Wrote {written} MSA GeoJSON files to {TRACTS_DIR}/')
    return centroids


def main():
    print('=== Step 1: Fetch Census Data ===')
    tract_df = fetch_all_tract_data(cache_dir=OUTPUT_DIR)

    print(f'\n=== Step 2: Compute Theil H Index ===')
    rankings, msa_tract_dfs = compute_all_msas(tract_df)

    print(f'\n=== Step 3: Fetch Tract Geometries ===')
    all_geoids = set(tract_df['geoid'])
    gdf = fetch_geometries(all_geoids, cache_dir=OUTPUT_DIR)

    print(f'\n=== Step 4: Write Output Files ===')
    centroids = build_tract_geojsons(rankings, msa_tract_dfs, gdf)
    build_msa_rankings(rankings, centroids)

    print(f'\n=== Summary ===')
    print(f'Total MSAs: {len(rankings)}')
    total_tracts = sum(len(df) for df in msa_tract_dfs.values())
    print(f'Total tracts: {total_tracts}')
    print(f'\nTop 10 most segregated metros:')
    top10 = rankings.head(10)
    for _, row in top10.iterrows():
        print(f'  {row["rank"]:3d}. {row["cbsa_name"]:<50s} H={row["theil_h"]:.4f}  pop={row["pop_total"]:>10,}')


if __name__ == '__main__':
    main()
