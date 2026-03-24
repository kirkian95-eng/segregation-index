import numpy as np
import pandas as pd


def entropy(shares):
    shares = np.asarray(shares, dtype=np.float64)
    mask = shares > 0
    result = np.zeros_like(shares)
    result[mask] = shares[mask] * np.log(shares[mask])
    return -result.sum(axis=-1)


def compute_theil_h(tract_df):
    pop_cols = ['pop_white', 'pop_black', 'pop_asian', 'pop_hispanic', 'pop_other']
    df = tract_df.copy()

    df[pop_cols] = df[pop_cols].fillna(0).astype(np.float64)
    df['pop_total'] = df['pop_total'].fillna(0).astype(np.float64)

    df = df[df['pop_total'] > 0].copy()
    if len(df) == 0:
        return 0.0, 0.0, df

    T = df['pop_total'].sum()
    metro_totals = df[pop_cols].sum()
    metro_shares = metro_totals / T
    E = entropy(metro_shares.values)

    if E == 0:
        df['tract_entropy'] = 0.0
        df['local_divergence'] = 0.0
        return 0.0, E, df

    tract_pops = df[pop_cols].values
    tract_totals = df['pop_total'].values[:, np.newaxis]
    tract_shares = np.divide(tract_pops, tract_totals, out=np.zeros_like(tract_pops), where=tract_totals > 0)
    tract_entropies = entropy(tract_shares)

    df['tract_entropy'] = tract_entropies
    df['local_divergence'] = (E - tract_entropies) / E

    weights = df['pop_total'].values / T
    H = np.sum(weights * (E - tract_entropies)) / E

    return float(H), float(E), df


def compute_all_msas(full_df):
    results = []
    msa_tract_dfs = {}

    pop_cols = ['pop_white', 'pop_black', 'pop_asian', 'pop_hispanic', 'pop_other']
    grouped = full_df.groupby('cbsa_code')

    for cbsa_code, group in grouped:
        H, E, scored_df = compute_theil_h(group)
        if len(scored_df) == 0:
            continue

        totals = scored_df[pop_cols].sum()
        total_pop = scored_df['pop_total'].sum()

        results.append({
            'cbsa_code': cbsa_code,
            'cbsa_name': scored_df['cbsa_name'].iloc[0],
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
        msa_tract_dfs[cbsa_code] = scored_df

    rankings = pd.DataFrame(results)
    rankings = rankings.sort_values('theil_h', ascending=False).reset_index(drop=True)
    rankings['rank'] = rankings.index + 1

    for col in ['pop_white', 'pop_black', 'pop_asian', 'pop_hispanic', 'pop_other']:
        pct_col = col.replace('pop_', 'pct_')
        rankings[pct_col] = rankings[col] / rankings['pop_total']

    return rankings, msa_tract_dfs


if __name__ == '__main__':
    import os
    csv_path = 'output/census_tract_data.csv'
    if os.path.exists(csv_path):
        df = pd.read_csv(csv_path, dtype={'state_fips': str, 'county_fips': str, 'tract_fips': str, 'geoid': str, 'cbsa_code': str})
        rankings, _ = compute_all_msas(df)
        print(rankings[['rank', 'cbsa_name', 'theil_h', 'pop_total']].head(20).to_string(index=False))
    else:
        print('Run fetch_census.py first.')
