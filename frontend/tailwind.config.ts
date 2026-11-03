import type { Config } from 'tailwindcss';
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#0E1018', 900: '#141722', 800: '#1B1F2D', 700: '#252A3B', 600: '#2F3549', 500: '#434A63' },
        mist: { 100: '#EEF0F8', 300: '#B9BFD6', 500: '#8189A6', 700: '#5A627F' },
        brand: { 300: '#A797FF', 400: '#8B78FF', 500: '#6E56FF', 600: '#5B42EB' },
        key: { 400: '#FFC44D', 500: '#FFB020', 600: '#E89A00' },
        ok: '#3DD68C', bad: '#FF6B6B',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['Figtree', 'system-ui', 'sans-serif'],
      },
      keyframes: { ping2: { '0%,100%': { transform: 'translateX(0)' }, '50%': { transform: 'translateX(var(--dx,120px))' } } },
    },
  },
  plugins: [],
};
export default config;
