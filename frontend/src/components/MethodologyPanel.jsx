import { useState } from 'react';

const SECTIONS = [
  {
    title: "What is Theil's H?",
    content: `Theil's H index measures how unevenly racial and ethnic groups are distributed across neighborhoods within a metropolitan area. A value of 0 means every census tract perfectly mirrors the metro's overall racial makeup. A value of 1 means complete segregation — each tract contains only one group.

Most U.S. metros fall between 0.05 and 0.45. The national median is around 0.15. Cities in the Midwest and Northeast tend to score higher, reflecting decades of discriminatory housing policies, redlining, and white flight.`,
  },
  {
    title: 'The Formula',
    content: `Theil's H is an information-theoretic measure based on entropy. It compares the diversity of individual tracts to the diversity of the metro as a whole.`,
    formula: `# Metro-level entropy (diversity)
E = -Σ (πₖ × ln(πₖ))     where πₖ = share of group k in the metro

# Tract-level entropy
eⱼ = -Σ (πⱼₖ × ln(πⱼₖ))  where πⱼₖ = share of group k in tract j

# Theil's H (weighted average of normalized divergences)
H = Σⱼ [ (tⱼ / T) × (E - eⱼ) / E ]

  tⱼ = population of tract j
  T  = total metro population

H ranges from 0 (perfectly integrated) to 1 (completely segregated)`,
  },
  {
    title: 'What the map shows',
    content: `When you select a metro area, each census tract is colored by its "local divergence" — how much that tract's racial mix differs from the metro average.

Red tracts are more homogeneous than the metro (they contribute to segregation). Blue tracts are more diverse than the metro average. The deeper the color, the stronger the effect.

This lets you see not just the overall segregation score, but where segregation concentrates geographically. In many cities, you can clearly see the legacy of redlining, highway construction, and suburban development patterns.`,
  },
  {
    title: 'Data sources',
    content: `All data comes from the U.S. Census Bureau's American Community Survey (ACS), 2022 5-year estimates, table B03002 (Hispanic or Latino Origin by Race).

Racial categories used: Non-Hispanic White, Non-Hispanic Black, Non-Hispanic Asian, Hispanic/Latino, and Other (calculated as total minus the four named groups).

Census tract boundaries are from the 2022 TIGER/Line shapefiles, simplified for web display. Metropolitan Statistical Area (MSA) definitions follow the 2023 OMB delineation.`,
  },
  {
    title: 'Limitations',
    content: `This analysis uses five broad racial/ethnic categories. Finer groupings (e.g., East Asian vs. South Asian, or Mexican vs. Puerto Rican) would reveal additional segregation patterns that this measure misses.

Theil's H is sensitive to how areas are divided. Census tracts average about 4,000 people, but vary in size. Larger tracts may mask internal segregation. The Modifiable Areal Unit Problem (MAUP) means different geographic boundaries would yield different results.

The 5-year ACS estimates have margins of error, especially for small tracts and small populations. Tracts with very small populations can produce extreme divergence scores that may not be meaningful.

Segregation is multidimensional — residential patterns don't capture workplace integration, school segregation, or social networks.`,
  },
  {
    title: 'References',
    content: `Iceland, J. (2004). "The Multigroup Entropy Index (Also Known as Theil's H or the Information Theory Index)." U.S. Census Bureau.

Reardon, S. F., & Firebaugh, G. (2002). "Measures of Multigroup Segregation." Sociological Methodology, 32(1), 33-67.

Massey, D. S., & Denton, N. A. (1988). "The Dimensions of Residential Segregation." Social Forces, 67(2), 281-315.

Roberto, E. (2015). "The Divergence Index: A Decomposable Measure of Segregation and Inequality." arXiv:1508.01167.`,
  },
];

export default function MethodologyPanel() {
  const [openIndex, setOpenIndex] = useState(null);
  const [expanded, setExpanded] = useState(false);

  const toggle = (idx) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <div className="border-t border-slate-200 bg-slate-50 flex-shrink-0">
      {/* Toggle bar */}
      <button
        onClick={() => setExpanded((e) => !e)}
        className="w-full flex items-center justify-between px-6 py-2.5 hover:bg-slate-100 transition-colors"
      >
        <span className="font-serif text-sm text-slate-700">
          Methodology &amp; Sources
        </span>
        <svg
          className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
            expanded ? 'rotate-180' : ''
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {/* Accordion content */}
      {expanded && (
        <div className="max-h-[40vh] overflow-y-auto px-6 pb-4">
          <div className="max-w-3xl">
            {SECTIONS.map((section, idx) => (
              <div key={idx} className="border-b border-slate-200 last:border-0">
                <button
                  onClick={() => toggle(idx)}
                  className="w-full flex items-center justify-between py-3 text-left group"
                >
                  <span className="text-sm font-medium text-slate-700 group-hover:text-seg-accent transition-colors">
                    {section.title}
                  </span>
                  <svg
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 flex-shrink-0 ml-2 ${
                      openIndex === idx ? 'rotate-180' : ''
                    }`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                </button>

                {openIndex === idx && (
                  <div className="pb-4">
                    <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                      {section.content}
                    </p>
                    {section.formula && (
                      <pre className="mt-3 bg-slate-800 text-slate-200 text-xs font-mono p-4 rounded-lg overflow-x-auto leading-relaxed">
                        {section.formula}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Footer */}
          <p className="text-[10px] text-slate-400 mt-4 pt-3 border-t border-slate-200">
            Built with Census ACS 2022 data. Segregation measured using Theil&rsquo;s H
            (multigroup entropy index). Tracts with zero population excluded.
          </p>
        </div>
      )}
    </div>
  );
}
