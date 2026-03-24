import os
import time
import requests
import pandas as pd
from tqdm import tqdm

STATE_FIPS = [
    '01','02','04','05','06','08','09','10','11','12','13','15','16','17','18',
    '19','20','21','22','23','24','25','26','27','28','29','30','31','32','33',
    '34','35','36','37','38','39','40','41','42','44','45','46','47','48','49',
    '50','51','53','54','55','56','72'
]

ACS_VARIABLES = [
    'B03002_001E',  # total
    'B03002_003E',  # NH White
    'B03002_004E',  # NH Black
    'B03002_006E',  # NH Asian
    'B03002_012E',  # Hispanic
]

ACS_BASE_URL = 'https://api.census.gov/data/2022/acs/acs5'
CBSA_CROSSWALK_URL = 'https://www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/2023/delineation-files/list1_2023.xlsx'

SENTINEL_VALUES = {-666666666, '-666666666', None, ''}


def _clean_value(v):
    if v in SENTINEL_VALUES:
        return 0
    try:
        return int(v)
    except (ValueError, TypeError):
        return 0


def _fetch_state_tracts(state_fips):
    params = {
        'get': ','.join(ACS_VARIABLES),
        'for': 'tract:*',
        'in': f'state:{state_fips}',
    }
    resp = requests.get(ACS_BASE_URL, params=params, timeout=60)
    resp.raise_for_status()
    data = resp.json()
    header = data[0]
    rows = data[1:]

    records = []
    for row in rows:
        d = dict(zip(header, row))
        total = _clean_value(d['B03002_001E'])
        white = _clean_value(d['B03002_003E'])
        black = _clean_value(d['B03002_004E'])
        asian = _clean_value(d['B03002_006E'])
        hispanic = _clean_value(d['B03002_012E'])
        other = max(0, total - white - black - asian - hispanic)

        state = d['state']
        county = d['county']
        tract = d['tract']
        geoid = f'{state}{county}{tract}'

        records.append({
            'state_fips': state,
            'county_fips': county,
            'tract_fips': tract,
            'geoid': geoid,
            'pop_total': total,
            'pop_white': white,
            'pop_black': black,
            'pop_asian': asian,
            'pop_hispanic': hispanic,
            'pop_other': other,
        })
    return records


def _fetch_cbsa_crosswalk(cache_dir):
    cache_path = os.path.join(cache_dir, 'cbsa_crosswalk.csv')
    if os.path.exists(cache_path):
        return pd.read_csv(cache_path, dtype=str)

    xls_path = os.path.join(cache_dir, 'list1_2023.xlsx')
    if not os.path.exists(xls_path):
        print('Downloading CBSA crosswalk...')
        resp = requests.get(CBSA_CROSSWALK_URL, timeout=120)
        resp.raise_for_status()
        with open(xls_path, 'wb') as f:
            f.write(resp.content)

    df = pd.read_excel(xls_path, dtype=str, header=2)
    df.columns = df.columns.str.strip()

    col_map = {}
    for col in df.columns:
        cl = col.lower()
        if 'cbsa' in cl and 'code' in cl:
            col_map['cbsa_code'] = col
        elif 'cbsa' in cl and 'title' in cl:
            col_map['cbsa_name'] = col
        elif 'fips state' in cl or col.lower() == 'fips state code':
            col_map['state_fips'] = col
        elif 'fips county' in cl or col.lower() == 'fips county code':
            col_map['county_fips'] = col
        elif 'metropolitan/micropolitan' in cl:
            col_map['metro_micro'] = col

    result = df.rename(columns={v: k for k, v in col_map.items()})

    if 'metro_micro' in result.columns:
        result = result[result['metro_micro'].str.contains('Metropolitan', na=False)]

    result = result[['cbsa_code', 'cbsa_name', 'state_fips', 'county_fips']].dropna()
    result['state_fips'] = result['state_fips'].str.zfill(2)
    result['county_fips'] = result['county_fips'].str.zfill(3)
    result.to_csv(cache_path, index=False)
    return result


def fetch_all_tract_data(cache_dir='output'):
    os.makedirs(cache_dir, exist_ok=True)
    csv_path = os.path.join(cache_dir, 'census_tract_data.csv')

    if os.path.exists(csv_path):
        print(f'Loading cached census data from {csv_path}')
        df = pd.read_csv(csv_path, dtype={'state_fips': str, 'county_fips': str, 'tract_fips': str, 'geoid': str, 'cbsa_code': str})
        return df

    all_records = []
    print('Fetching tract-level race data from Census ACS...')
    for fips in tqdm(STATE_FIPS, desc='States'):
        try:
            records = _fetch_state_tracts(fips)
            all_records.extend(records)
        except Exception as e:
            print(f'  WARNING: Failed for state {fips}: {e}')
        time.sleep(0.5)

    df = pd.DataFrame(all_records)
    print(f'Fetched {len(df)} tracts across {df["state_fips"].nunique()} states')

    cbsa = _fetch_cbsa_crosswalk(cache_dir)
    df = df.merge(cbsa[['state_fips', 'county_fips', 'cbsa_code', 'cbsa_name']],
                  on=['state_fips', 'county_fips'], how='left')

    before = len(df)
    df = df.dropna(subset=['cbsa_code'])
    print(f'Kept {len(df)} tracts in metropolitan CBSAs (dropped {before - len(df)} non-metro tracts)')

    df['cbsa_code'] = df['cbsa_code'].astype(str)
    df.to_csv(csv_path, index=False)
    print(f'Saved to {csv_path}')
    return df


if __name__ == '__main__':
    df = fetch_all_tract_data()
    print(df.head())
    print(f'\nShape: {df.shape}')
