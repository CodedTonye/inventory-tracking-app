/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          50: '#eef8f4',
          100: '#d5eee3',
          200: '#adddca',
          300: '#78c4aa',
          400: '#42a486',
          500: '#21876b',
          600: '#136b53',
          700: '#0e5542',
          800: '#0b4436',
          900: '#08372c',
          950: '#042019',
        },
        pine: {
          900: '#0c1914',
          950: '#07100d',
        },
        gold: {
          50: '#fdf8eb',
          100: '#f9ecc7',
          200: '#f3d88c',
          400: '#e2a93b',
          500: '#c88a22',
          600: '#a46b16',
          700: '#815014',
        },
        terracotta: {
          50: '#fdf2f1',
          100: '#fbe2df',
          500: '#d4493f',
          600: '#ba362d',
          700: '#992a23',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(7, 25, 19, 0.05), 0 6px 20px rgba(7, 25, 19, 0.04)',
        glow: '0 0 0 3px rgba(19, 107, 83, 0.18)',
      },
    },
  },
  plugins: [],
};
