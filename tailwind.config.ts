import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Tight"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'Menlo', 'monospace'],
      },
      colors: {
        limeaccent: '#d6ff4d',
        ink: 'var(--ink)',
        mut: 'var(--mut)',
        surface: 'var(--gray)',
        line: 'var(--line)',
      },
      borderRadius: {
        card: '24px',
        hero: '28px',
      },
    },
  },
  plugins: [],
} satisfies Config;
