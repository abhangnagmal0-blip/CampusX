/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        surface: {
          canvas: '#FAF8F5',
          card: '#FFFFFF',
          border: '#E7E2D8',
          muted: '#F2EFE9',
          hover: '#EAE5DC',
        },
        ink: {
          primary: '#1C1917',
          secondary: '#57534E',
          muted: '#78716C',
        },
        brand: {
          DEFAULT: '#1B5E4A',
          hover: '#144738',
          tint: '#E6F2EE',
        },
        accent: {
          DEFAULT: '#C85A32',
          hover: '#A84824',
          tint: '#FAEDE8',
        },
        status: {
          success: '#15803D',
          'success-bg': '#DCFCE7',
          warning: '#B45309',
          'warning-bg': '#FEF3C7',
          danger: '#BE123C',
          'danger-bg': '#FFE4E6',
          info: '#7A6329',
          'info-bg': '#F5EFE0',
        },
      },
      boxShadow: {
        card: '0 1px 2px 0 rgba(28, 25, 23, 0.05)',
        float: '0 10px 25px -5px rgba(28, 25, 23, 0.10), 0 4px 10px -4px rgba(28, 25, 23, 0.05)',
      },
    },
  },
  plugins: [],
};
