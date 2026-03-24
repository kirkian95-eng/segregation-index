/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ['"DM Serif Display"', 'Georgia', 'serif'],
        sans: ['"Source Sans 3"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Consolas', 'monospace'],
      },
      colors: {
        seg: {
          bg: '#0f172a',
          surface: '#1e293b',
          border: '#334155',
          muted: '#94a3b8',
          accent: '#e05e35',
          'accent-light': '#f0856a',
          warm: '#fef3c7',
          'warm-dark': '#92400e',
        },
      },
    },
  },
  plugins: [],
};
