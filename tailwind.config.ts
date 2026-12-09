import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ops: {
          bg: '#081522',
          surface: '#0C1C2B',
          elevated: '#102535',
          border: '#203849',
          text: '#F0F6FA',
          secondary: '#9DB1BF',
          muted: '#6F8796',
          teal: '#38D6C3',
          blue: '#4A9EFF',
          amber: '#E9AE58',
          red: '#EF6464',
          green: '#53C99A',
        },
        navy: {
          950: '#07111D',
          900: '#081522',
          850: '#0C1C2B',
          800: '#102535',
          700: '#203849',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
