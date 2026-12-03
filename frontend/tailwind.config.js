/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        lavender: {
          50: '#F8F7FF',
          100: '#F1EEFF',
          200: '#E4DDFF',
          300: '#CFC1FF',
          400: '#B098FF',
          500: '#8E6BFF',
          600: '#764AF1',
          700: '#6438D6',
          800: '#532EB2',
          900: '#452790',
        },
        blush: {
          50: '#FFF5F9',
          100: '#FFEBF3',
          200: '#FFD6E7',
          300: '#FFB3D1',
          400: '#FF80B3',
          500: '#F44D90',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 4px 20px -2px rgba(118, 74, 241, 0.08), 0 2px 6px -1px rgba(118, 74, 241, 0.04)',
        card: '0 10px 30px -5px rgba(118, 74, 241, 0.10)',
      },
    },
  },
  plugins: [],
}
