/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          950: 'rgb(var(--ink-950) / <alpha-value>)',
          900: 'rgb(var(--ink-900) / <alpha-value>)',
          850: 'rgb(var(--ink-850) / <alpha-value>)',
          800: 'rgb(var(--ink-800) / <alpha-value>)',
          700: 'rgb(var(--ink-700) / <alpha-value>)',
          600: 'rgb(var(--ink-600) / <alpha-value>)',
          500: 'rgb(var(--ink-500) / <alpha-value>)',
        },
        mist: {
          100: 'rgb(var(--mist-100) / <alpha-value>)',
          200: 'rgb(var(--mist-200) / <alpha-value>)',
          300: 'rgb(var(--mist-300) / <alpha-value>)',
          400: 'rgb(var(--mist-400) / <alpha-value>)',
          500: 'rgb(var(--mist-500) / <alpha-value>)',
          700: 'rgb(var(--mist-700) / <alpha-value>)',
        },
        brand: {
          300: '#A797FF',
          400: '#8B78FF',
          500: '#6E56FF',
          600: '#5B42EB',
        },
        key: {
          400: '#FFC44D',
          500: '#FFB020',
          600: '#E89A00',
        },
        ok: '#3DD68C',
        bad: '#FF6B6B',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['Figtree', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        ping2: {
          '0%,100%': { transform: 'translateX(0)' },
          '50%': { transform: 'translateX(var(--dx,120px))' },
        },
      },
    },
  },
  plugins: [],
};
