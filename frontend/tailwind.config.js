/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        twiggy: {
          50: '#F5F3FF',
          100: '#EDE9FE',
          200: '#DDD6FE',
          300: '#C4B5FD',
          400: '#A78BFA',
          500: '#8B5CF6',
          600: '#7C3AED',
          700: '#6D28D9',
          800: '#5B21B6',
          900: '#4C1D95',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 4px 24px -4px rgba(109, 40, 217, 0.08), 0 2px 8px -2px rgba(17, 24, 39, 0.04)',
        card: '0 2px 12px -2px rgba(109, 40, 217, 0.06), 0 1px 3px rgba(17, 24, 39, 0.04)',
        glow: '0 8px 28px -6px rgba(124, 58, 237, 0.35)',
      },
    },
  },
  plugins: [],
};
