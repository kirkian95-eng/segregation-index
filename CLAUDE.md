# The Segregation Index

Static-build web application: Python data pipeline (Census API → Theil's H computation → JSON/GeoJSON) + React frontend (MapLibre GL JS choropleth maps).

## Stack
- **Pipeline:** Python 3, pandas, geopandas, numpy, shapely
- **Frontend:** React 18, Vite 5, MapLibre GL JS, react-map-gl, Tailwind CSS 3.4, react-window
- **Data:** ACS 2022 5-year estimates (B03002), TIGER/Line shapefiles, 2023 CBSA delineations

## Commands
- `cd data-pipeline && python3 build_outputs.py` — run MSA pipeline (393 MSAs)
- `cd data-pipeline && python3 build_city_outputs.py` — run city pipeline (500 cities)
- `cd frontend && npm run dev -- --host 0.0.0.0 --port 5005` — dev server
- `cd frontend && npx vite build` — production build

## Design Context

### Users
Researchers, journalists, policy advocates, and curious citizens exploring residential segregation patterns in U.S. metro areas and cities. The tool should serve both a data journalist writing a story and a resident who wants to understand their city.

### Brand Personality
**Authoritative, clean, serious.** A data journalism piece, not a dashboard. It earns trust through restraint — the data speaks, the interface stays out of the way.

### Aesthetic Direction
- **Reference:** NYT Upshot — clean maps, restrained palette, serif headlines
- **Anti-references:** Generic dashboards, Material UI defaults, decorative gradients or illustrations
- Dark sidebar (#0f172a) + light map area. The map is the hero
- DM Serif Display (headlines), Source Sans 3 (body), JetBrains Mono (numbers)
- Warm red-orange accent (#e05e35) used sparingly. Choropleth colors are the primary visual language

### Design Principles
1. **The data is the design.** If a visual element doesn't encode information, question whether it belongs.
2. **Earned trust through restraint.** Muted base map, precise numbers, methodology accessible but not forced.
3. **Progressive disclosure.** National → metro → tract → tooltip. Each layer adds information without overwhelming.
4. **Numbers deserve respect.** Monospaced, aligned, appropriately precise.
5. **Transitions convey geography.** flyTo animations preserve spatial context, not decoration.
