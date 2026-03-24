import { scaleSequential, scaleLinear, scaleLog } from 'd3-scale';
import { interpolateYlOrRd, interpolateRdBu } from 'd3-scale-chromatic';

/**
 * Racial group colors — consistent across all components.
 */
export const racialGroupColors = {
  white: '#4e79a7',
  black: '#f28e2b',
  asian: '#59a14f',
  hispanic: '#e15759',
  other: '#76b7b2',
};

export const racialGroupLabels = {
  white: 'White',
  black: 'Black',
  asian: 'Asian',
  hispanic: 'Hispanic',
  other: 'Other',
};

/**
 * Map local_divergence to a diverging RdBu color.
 * local_divergence = (E - tract_entropy) / E
 *   - Values near 0 → tract matches metro diversity → blue (middle/cool)
 *   - Values near 1 → tract is highly homogeneous → red
 *   - Negative values → tract is more diverse than metro → deep blue
 *
 * RdBu: 0=red, 0.5=white, 1=blue
 * We invert so high divergence = red.
 */
const divergenceScale = scaleLinear()
  .domain([-0.3, 0, 0.5, 1.0])
  .range([1.0, 0.65, 0.35, 0.0])
  .clamp(true);

export function divergenceToColor(d) {
  return interpolateRdBu(divergenceScale(d));
}

/**
 * Build MapLibre interpolate expression for fill-color based on local_divergence.
 * This is critical for performance — avoids per-feature JS callbacks.
 */
export function divergenceColorExpression() {
  return [
    'interpolate',
    ['linear'],
    ['get', 'local_divergence'],
    -0.3, interpolateRdBu(1.0),    // deep blue — more diverse than metro
    0.0,  interpolateRdBu(0.65),   // light blue — matches metro
    0.5,  interpolateRdBu(0.35),   // light red — somewhat segregated
    1.0,  interpolateRdBu(0.0),    // deep red — highly segregated
  ];
}

/**
 * Map Theil's H (0–~0.7) to a YlOrRd sequential color.
 */
const theilScale = scaleSequential(interpolateYlOrRd).domain([0, 0.55]);

export function theilHToColor(h) {
  return theilScale(Math.max(0, Math.min(h, 0.55)));
}

/**
 * MapLibre expression for circle color based on theil_h.
 */
export function theilHColorExpression() {
  return [
    'interpolate',
    ['linear'],
    ['get', 'theil_h'],
    0.0,  interpolateYlOrRd(0),
    0.1,  interpolateYlOrRd(0.18),
    0.2,  interpolateYlOrRd(0.36),
    0.3,  interpolateYlOrRd(0.55),
    0.4,  interpolateYlOrRd(0.73),
    0.55, interpolateYlOrRd(1.0),
  ];
}

/**
 * Map population to circle radius using log scale.
 */
const radiusScale = scaleLog().domain([50000, 20000000]).range([4, 28]).clamp(true);

export function getCircleRadius(pop) {
  return radiusScale(Math.max(pop, 50000));
}

/**
 * MapLibre expression for circle radius based on population.
 */
export function circleRadiusExpression() {
  return [
    'interpolate',
    ['linear'],
    ['log10', ['max', ['get', 'pop_total'], 50000]],
    Math.log10(50000),    4,
    Math.log10(200000),   8,
    Math.log10(1000000),  14,
    Math.log10(5000000),  22,
    Math.log10(20000000), 28,
  ];
}

/**
 * MapLibre expression for tract fill-color by racial group concentration.
 * Uses a sequential scale from transparent/light → group's signature color.
 */
export function groupConcentrationExpression(group) {
  const color = racialGroupColors[group];
  return [
    'interpolate',
    ['linear'],
    ['get', `pct_${group}`],
    0.0, 'rgba(240,240,240,0.4)',
    0.2, mixColor(color, 0.2),
    0.5, mixColor(color, 0.55),
    0.8, mixColor(color, 0.85),
    1.0, color,
  ];
}

function mixColor(hex, t) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const mr = Math.round(240 + (r - 240) * t);
  const mg = Math.round(240 + (g - 240) * t);
  const mb = Math.round(240 + (b - 240) * t);
  return `rgb(${mr},${mg},${mb})`;
}

/**
 * Generate a CSS gradient string for a group concentration legend.
 */
export function groupConcentrationGradient(group) {
  const color = racialGroupColors[group];
  const stops = [0, 0.2, 0.5, 0.8, 1.0].map(
    (t) => mixColor(color, t)
  );
  return `linear-gradient(to right, rgba(240,240,240,0.4), ${stops.join(', ')})`;
}

/**
 * Format a number with commas: 1234567 → "1,234,567"
 */
export function formatNumber(n) {
  if (n == null) return '—';
  return Math.round(n).toLocaleString('en-US');
}

/**
 * Format a percentage: 0.4523 → "45.2%"
 */
export function formatPct(n) {
  if (n == null) return '—';
  return `${(n * 100).toFixed(1)}%`;
}

/**
 * Format Theil's H: 0.3456 → "0.346"
 */
export function formatH(h) {
  if (h == null) return '—';
  return h.toFixed(3);
}
