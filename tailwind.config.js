/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // As cores "white", "black", "mist" e as superfícies vêm de variáveis CSS:
      // no tema claro "white" vira a cor do texto escuro, e vice-versa.
      colors: {
        white: 'rgb(var(--ink) / <alpha-value>)',
        black: 'rgb(var(--inv) / <alpha-value>)',
        mist: 'rgb(var(--mist) / <alpha-value>)',
        canvas: 'rgb(var(--canvas) / <alpha-value>)',
        panel: 'rgb(var(--panel) / <alpha-value>)',
        hero1: 'rgb(var(--hero1) / <alpha-value>)',
        hero2: 'rgb(var(--hero2) / <alpha-value>)',
        graphite: { DEFAULT: '#202321', 950: 'rgb(var(--s950) / <alpha-value>)', 900: 'rgb(var(--s900) / <alpha-value>)', 800: 'rgb(var(--s800) / <alpha-value>)', 700: 'rgb(var(--s700) / <alpha-value>)', 600: '#363B37', 500: '#4A504B', 400: '#6B726C' },
        lime: { DEFAULT: '#B8F23B', 600: '#9ED61F', 300: '#D4F78A', 100: '#F0FCD6' },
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
