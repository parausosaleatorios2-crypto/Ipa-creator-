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
        sans: ['"Plus Jakarta Sans Variable"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Bricolage Grotesque Variable"', '"Plus Jakarta Sans Variable"', 'system-ui', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(255,255,255,0.05) inset, 0 20px 40px -24px rgba(0,0,0,0.7)',
        glow: '0 10px 30px -10px rgba(184,242,59,0.55)',
        lift: '0 24px 60px -20px rgba(0,0,0,0.8)',
      },
      borderRadius: { '4xl': '2rem' },
      keyframes: {
        rise: { from: { opacity: '0', transform: 'translateY(10px)' }, to: { opacity: '1', transform: 'none' } },
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
      },
      animation: { rise: 'rise .5s cubic-bezier(.2,.8,.2,1) both', shimmer: 'shimmer 6s linear infinite' },
    },
  },
  plugins: [],
};
