/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        graphite: { DEFAULT: '#202321', 950: '#141615', 900: '#1A1C1B', 800: '#202321', 700: '#2A2E2B', 600: '#363B37', 500: '#4A504B', 400: '#6B726C' },
        lime: { DEFAULT: '#B8F23B', 600: '#9ED61F', 300: '#D4F78A', 100: '#F0FCD6' },
        mist: '#E8EBE7',
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Space Grotesk"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: { card: '0 1px 0 rgba(255,255,255,0.04) inset, 0 8px 24px -12px rgba(0,0,0,0.5)' },
    },
  },
  plugins: [],
};
