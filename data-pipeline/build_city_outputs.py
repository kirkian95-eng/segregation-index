import os
import sys
import json
import time
import numpy as np
import pandas as pd
import geopandas as gpd
import requests
from tqdm import tqdm
from compute_theil import compute_theil_h

OUTPUT_DIR = 'output'
TRACTS_DIR = os.path.join(OUTPUT_DIR, 'tracts')
SHAPEFILE_DIR = os.path.join(OUTPUT_DIR, 'shapefiles')

STATE_FIPS = [
    '01','02','04','05','06','08','09','10','11','12','13','15','16','17','18',
    '19','20','21','22','23','24','25','26','27','28','29','30','31','32','33',
    '34','35','36','37','38','39','40','41','42','44','45','46','47','48','49',
    '50','51','53','54','55','56','72'
]

FIPS_TO_ABBR = {
    '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA',
    '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC', '12': 'FL',
    '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN',
    '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME',
    '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS',
    '29': 'MO', '30': 'MT', '31': 'NE', '32': 'NV', '33': 'NH',
    '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND',
    '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI',
    '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT',
    '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI',
    '56': 'WY', '72': 'PR',
}

PLACE_URL_PATTERN = 'https://www2.census.gov/geo/tiger/TIGER2022/PLACE/tl_2022_{state_fips}_place.zip'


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


# ── Step 1: Download TIGER place shapefiles ──────────────────────────────────

def download_place_shapefiles():
    os.makedirs(SHAPEFILE_DIR, exist_ok=True)
    downloaded = 0
    for fips in tqdm(STATE_FIPS, desc='Place shapefiles'):
        zip_path = os.path.join(SHAPEFILE_DIR, f'tl_2022_{fips}_place.zip')
        if os.path.exists(zip_path):
            continue
        url = PLACE_URL_PATTERN.format(state_fips=fips)
        try:
            resp = requests.get(url, timeout=120, stream=True)
            resp.raise_for_status()
            with open(zip_path, 'wb') as f:
                for chunk in resp.iter_content(chunk_size=8192):
                    f.write(chunk)
            downloaded += 1
        except Exception as e:
            print(f'  WARNING: Failed for state {fips}: {e}')
        time.sleep(0.5)
    print(f'Downloaded {downloaded} new place shapefiles (total cached: {len(STATE_FIPS)})')


# ── Step 2: Build tract-to-place crosswalk via spatial join ───────────────────

def build_crosswalk():
    crosswalk_path = os.path.join(OUTPUT_DIR, 'tract_place_crosswalk.csv')
    if os.path.exists(crosswalk_path):
        print(f'Loading cached crosswalk from {crosswalk_path}')
        return pd.read_csv(crosswalk_path, dtype=str)

    all_rows = []
    for fips in tqdm(STATE_FIPS, desc='Spatial join'):
        tract_zip = os.path.join(SHAPEFILE_DIR, f'tl_2022_{fips}_tract.zip')
        place_zip = os.path.join(SHAPEFILE_DIR, f'tl_2022_{fips}_place.zip')
        if not os.path.exists(tract_zip) or not os.path.exists(place_zip):
            print(f'  WARNING: Missing shapefile for state {fips}, skipping')
            continue

        try:
            tracts = gpd.read_file(tract_zip, engine='pyogrio')
            places = gpd.read_file(place_zip, engine='pyogrio')
        except Exception as e:
            print(f'  WARNING: Error reading shapefiles for state {fips}: {e}')
            continue

        # Filter to incorporated places only (CLASSFP == 'C1')
        places = places[places['CLASSFP'] == 'C1'].copy()
        if len(places) == 0:
            continue

        # Ensure same CRS
        if tracts.crs != places.crs:
            places = places.to_crs(tracts.crs)

        # Compute tract centroids and spatial join
        tract_centroids = tracts[['GEOID', 'geometry']].copy()
        tract_centroids['geometry'] = tract_centroids.geometry.centroid

        joined = gpd.sjoin(tract_centroids, places[['PLACEFP', 'NAME', 'geometry']], predicate='within')

        for _, row in joined.iterrows():
            all_rows.append({
                'geoid': row['GEOID'],
                'state_fips': fips,
                'place_fips': row['PLACEFP'],
                'place_name': row['NAME'],
            })

    crosswalk = pd.DataFrame(all_rows)
    crosswalk.to_csv(crosswalk_path, index=False)
    print(f'Built crosswalk: {len(crosswalk)} tract-place mappings, saved to {crosswalk_path}')
    return crosswalk


# ── Step 3: Compute Theil's H per city ───────────────────────────────────────

def compute_city_theil(tract_df, crosswalk):
    pop_cols = ['pop_white', 'pop_black', 'pop_asian', 'pop_hispanic', 'pop_other']

    merged = tract_df.merge(crosswalk, on='geoid', how='inner')
    # Use state_fips from crosswalk (it has the place context)
    # Create place_geoid = state_fips + place_fips (7 digits)
    merged['place_geoid'] = merged['state_fips_y'] + merged['place_fips']

    results = []
    city_tract_dfs = {}
    grouped = merged.groupby('place_geoid')

    for place_geoid, group in tqdm(grouped, desc='Computing Theil H per city'):
        if len(group) < 10:
            continue

        H, E, scored_df = compute_theil_h(group)
        if len(scored_df) == 0:
            continue

        totals = scored_df[pop_cols].sum()
        total_pop = scored_df['pop_total'].sum()

        results.append({
            'place_geoid': place_geoid,
            'place_name': group['place_name'].iloc[0],
            'state_fips': place_geoid[:2],
            'state_abbr': FIPS_TO_ABBR.get(place_geoid[:2], '??'),
            'theil_h': H,
            'metro_entropy': E,
            'pop_total': int(total_pop),
            'pop_white': int(totals['pop_white']),
            'pop_black': int(totals['pop_black']),
            'pop_asian': int(totals['pop_asian']),
            'pop_hispanic': int(totals['pop_hispanic']),
            'pop_other': int(totals['pop_other']),
            'num_tracts': len(scored_df),
        })
        city_tract_dfs[place_geoid] = scored_df

    rankings = pd.DataFrame(results)

    # Sort by population descending, take top 500
    rankings = rankings.sort_values('pop_total', ascending=False).head(500).copy()

    # Filter city_tract_dfs to only keep top 500
    keep_geoids = set(rankings['place_geoid'])
    city_tract_dfs = {k: v for k, v in city_tract_dfs.items() if k in keep_geoids}

    # Re-sort by theil_h descending and assign ranks
    rankings = rankings.sort_values('theil_h', ascending=False).reset_index(drop=True)
    rankings['rank'] = rankings.index + 1

    for col in pop_cols:
        pct_col = col.replace('pop_', 'pct_')
        rankings[pct_col] = rankings[col] / rankings['pop_total']

    print(f'Computed Theil H for {len(rankings)} cities ({sum(len(v) for v in city_tract_dfs.values())} tracts)')
    return rankings, city_tract_dfs


# ── Step 4 & 5: Build tract GeoJSONs and city rankings ──────────────────────

def build_city_tract_geojsons(rankings, city_tract_dfs):
    """Build per-city GeoJSON files. Returns dict of place_geoid -> (lat, lng)."""
    os.makedirs(TRACTS_DIR, exist_ok=True)

    # Load all needed tract geometries by state
    needed_geoids = set()
    for df in city_tract_dfs.values():
        needed_geoids.update(df['geoid'].tolist())

    needed_states = sorted({g[:2] for g in needed_geoids})
    geo_lookup = {}

    print(f'Loading tract geometries for {len(needed_states)} states...')
    for fips in tqdm(needed_states, desc='Loading geometries'):
        zip_path = os.path.join(SHAPEFILE_DIR, f'tl_2022_{fips}_tract.zip')
        if not os.path.exists(zip_path):
            continue
        try:
            gdf = gpd.read_file(zip_path, engine='pyogrio')
            gdf = gdf[gdf['GEOID'].isin(needed_geoids)][['GEOID', 'geometry']].copy()
            gdf['geometry'] = gdf['geometry'].simplify(tolerance=0.001, preserve_topology=True)
            for _, row in gdf.iterrows():
                geo_lookup[row['GEOID']] = row['geometry']
        except Exception as e:
            print(f'  WARNING: Failed loading geometry for state {fips}: {e}')

    print(f'Loaded {len(geo_lookup)} tract geometries')

    pop_cols = ['pop_white', 'pop_black', 'pop_asian', 'pop_hispanic', 'pop_other']
    written = 0
    centroids = {}

    for _, city_row in tqdm(rankings.iterrows(), total=len(rankings), desc='Writing city GeoJSONs'):
        place_geoid = city_row['place_geoid']
        if place_geoid not in city_tract_dfs:
            continue

        tract_df = city_tract_dfs[place_geoid]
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
            all_bounds.append(geom.bounds)

        if not features:
            continue

        bounds_arr = np.array(all_bounds)
        bbox = [
            round(float(bounds_arr[:, 0].min()), 4),
            round(float(bounds_arr[:, 1].min()), 4),
            round(float(bounds_arr[:, 2].max()), 4),
            round(float(bounds_arr[:, 3].max()), 4),
        ]

        centroids[place_geoid] = (
            round((bbox[1] + bbox[3]) / 2, 4),
            round((bbox[0] + bbox[2]) / 2, 4),
        )

        collection = {
            'type': 'FeatureCollection',
            'properties': {
                'place_geoid': place_geoid,
                'place_name': city_row['place_name'],
                'state_abbr': city_row['state_abbr'],
                'theil_h': round(city_row['theil_h'], 4),
                'metro_entropy': round(city_row['metro_entropy'], 4),
                'bbox': bbox,
            },
            'features': features,
        }

        out_path = os.path.join(TRACTS_DIR, f'place_{place_geoid}.json')
        with open(out_path, 'w') as f:
            json.dump(collection, f, cls=NumpyEncoder)
        written += 1

    print(f'Wrote {written} city GeoJSON files to {TRACTS_DIR}/')
    return centroids


def build_city_rankings(rankings, centroids):
    out_path = os.path.join(OUTPUT_DIR, 'city_rankings.json')
    records = []
    for _, row in rankings.iterrows():
        place_geoid = row['place_geoid']
        lat, lng = centroids.get(place_geoid, (None, None))
        records.append({
            'place_geoid': place_geoid,
            'place_name': row['place_name'],
            'state_abbr': row['state_abbr'],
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
    print(f'Wrote {out_path} ({len(records)} cities)')


# ── Main ─────────────────────────────────────────────────────────────────────

def main():
    print('=== Step 1: Download Place Shapefiles ===')
    download_place_shapefiles()

    print('\n=== Step 2: Build Tract-to-Place Crosswalk ===')
    crosswalk = build_crosswalk()

    print('\n=== Step 3: Compute Theil H per City ===')
    csv_path = os.path.join(OUTPUT_DIR, 'census_tract_data.csv')
    tract_df = pd.read_csv(csv_path, dtype={
        'state_fips': str, 'county_fips': str, 'tract_fips': str,
        'geoid': str, 'cbsa_code': str,
    })
    rankings, city_tract_dfs = compute_city_theil(tract_df, crosswalk)

    print('\n=== Step 4: Build Tract GeoJSONs ===')
    centroids = build_city_tract_geojsons(rankings, city_tract_dfs)

    print('\n=== Step 5: Write City Rankings ===')
    build_city_rankings(rankings, centroids)

    print('\n=== Summary ===')
    total_tracts = sum(len(df) for df in city_tract_dfs.values())
    print(f'Total cities: {len(rankings)}')
    print(f'Total tracts: {total_tracts}')
    print(f'\nTop 10 most segregated cities:')
    top10 = rankings.head(10)
    for _, row in top10.iterrows():
        print(f'  {row["rank"]:3d}. {row["place_name"] + ", " + row["state_abbr"]:<40s} H={row["theil_h"]:.4f}  pop={row["pop_total"]:>10,}  tracts={row["num_tracts"]}')


if __name__ == '__main__':
    main()
