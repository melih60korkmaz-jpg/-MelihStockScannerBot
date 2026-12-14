/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 50: '#EEF3FF', 100: '#DCE6FB', 200: '#B7C9F2', 300: '#8AA5E3', 400: '#5A7CCB', 500: '#34559F', 600: '#1F3B7D', 700: '#162D63', 800: '#0F2150', 900: '#0B1F4B', 950: '#071334' },
        sky2: { 50: '#EFF8FF', 100: '#DDF0FF', 200: '#BCE2FF', 300: '#8FD0FF', 400: '#5BB8FA', 500: '#2F9BEA' },
        teal2: { 100: '#CCFBF1', 300: '#5EEAD4', 400: '#2DD4BF', 500: '#14B8A6', 600: '#0D9488' },
      },
      fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
      boxShadow: { soft: '0 8px 30px -12px rgba(11,31,75,.25)' },
    },
  },
  plugins: [],
};
