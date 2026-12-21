import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        zambia: {
          green: '#198A00',
          greenLight: '#22A808',
          greenDark: '#0D5E00',
          copper: '#EF7D00',
          gold: '#F59E0B',
          red: '#DE2010',
          black: '#111111',
        },
        ebay: {
          blue: '#198A00',
          blueHover: '#126B00',
          red: '#DE2010',
          yellow: '#EF7D00',
          green: '#198A00',
          emerald: '#15803D',
          emeraldBg: '#ECFDF3',
          ink: '#191919',
          muted: '#6B7280',
          canvas: '#FFFFFF',
          panel: '#F7F7F7',
        },
        navy: {
          950: '#111111',
          900: '#191919',
          800: '#2E2E2E',
          700: '#198A00',
        },
        trust: {
          700: '#0F6B00',
          600: '#198A00',
          500: '#22A808',
          100: '#E6F5E3',
          50: '#F2FBF0',
        },
        surface: {
          warm: '#F7F7F7',
          card: '#FFFFFF',
          border: '#E5E5E5',
        },
      },
    },
  },
  plugins: [],
};

export default config;
