import os
import time
import requests
import pandas as pd
import geopandas as gpd
from tqdm import tqdm

TIGER_URL_PATTERN = 'https://www2.census.gov/geo/tiger/TIGER2022/TRACT/tl_2022_{state_fips}_tract.zip'

STATE_FIPS = [
    '01','02','04','05','06','08','09','10','11','12','13','15','16','17','18',
    '19','20','21','22','23','24','25','26','27','28','29','30','31','32','33',
    '34','35','36','37','38','39','40','41','42','44','45','46','47','48','49',
    '50','51','53','54','55','56','72'
]


def _download_shapefile(state_fips, cache_dir):
    shapefile_dir = os.path.join(cache_dir, 'shapefiles')
    os.makedirs(shapefile_dir, exist_ok=True)

    zip_path = os.path.join(shapefile_dir, f'tl_2022_{state_fips}_tract.zip')
    if os.path.exists(zip_path):
        return zip_path

    url = TIGER_URL_PATTERN.format(state_fips=state_fips)
    resp = requests.get(url, timeout=120, stream=True)
    resp.raise_for_status()
    with open(zip_path, 'wb') as f:
        for chunk in resp.iter_content(chunk_size=8192):
            f.write(chunk)
    return zip_path


def fetch_geometries(tract_geoids, cache_dir='output'):
    os.makedirs(os.path.join(cache_dir, 'shapefiles'), exist_ok=True)
    geoid_set = set(tract_geoids)
    needed_states = sorted({g[:2] for g in geoid_set})

    all_gdfs = []
    print(f'Downloading tract shapefiles for {len(needed_states)} states...')

    for fips in tqdm(needed_states, desc='Shapefiles'):
        try:
            zip_path = _download_shapefile(fips, cache_dir)
            gdf = gpd.read_file(zip_path, engine='pyogrio')
            gdf = gdf[gdf['GEOID'].isin(geoid_set)][['GEOID', 'geometry']].copy()
            gdf = gdf.rename(columns={'GEOID': 'geoid'})
            if len(gdf) > 0:
                gdf['geometry'] = gdf['geometry'].simplify(tolerance=0.001, preserve_topology=True)
                all_gdfs.append(gdf)
        except Exception as e:
            print(f'  WARNING: Failed for state {fips}: {e}')
        time.sleep(0.5)

    if not all_gdfs:
        return gpd.GeoDataFrame(columns=['geoid', 'geometry'])

    result = gpd.GeoDataFrame(pd.concat(all_gdfs, ignore_index=True), crs=all_gdfs[0].crs)
    print(f'Loaded {len(result)} tract geometries')
    return result


if __name__ == '__main__':
    csv_path = 'output/census_tract_data.csv'
    if os.path.exists(csv_path):
        df = pd.read_csv(csv_path, dtype=str)
        geoids = set(df['geoid'])
        gdf = fetch_geometries(geoids)
        print(f'Result: {len(gdf)} geometries')
    else:
        print('Run fetch_census.py first to generate tract data.')
