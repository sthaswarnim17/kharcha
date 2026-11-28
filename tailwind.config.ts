import type { Config } from 'tailwindcss';

// Colour tokens are the portfolio's (swarnim-main/src/index.css), built only from the six
// supplied colours. `over` is burgundy: small marks only, always carrying cream text.
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: 'hsl(var(--card))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        muted: {
          foreground: 'hsl(var(--muted-foreground))',
        },
        over: {
          DEFAULT: 'hsl(var(--over))',
          foreground: 'hsl(var(--over-foreground))',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Instrument Serif', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
} satisfies Config;
