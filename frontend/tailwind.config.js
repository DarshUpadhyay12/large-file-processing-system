/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        app: {
          bg: '#FFFFFF',
          subtle: '#F5F6F7',
          sidebar: '#FAFAFA',
          border: '#D8DEE4',
          'border-subtle': '#EAECEF',
          text: '#24292F',
          muted: '#57606A',
          hover: '#F3F4F6'
        },
        primary: {
          DEFAULT: '#2563EB',
          hover: '#1D4ED8',
          subtle: '#EFF6FF',
          border: '#BFDBFE'
        },
        success: {
          DEFAULT: '#16835D',
          subtle: '#EDF7F2',
          border: '#BDE4D2'
        },
        warning: {
          DEFAULT: '#C47A19',
          subtle: '#FEF8EE',
          border: '#F8DCB5'
        },
        danger: {
          DEFAULT: '#CF3A3A',
          hover: '#B91C1C',
          subtle: '#FDF2F2',
          border: '#FAC7C7'
        }
      },
      borderRadius: {
        none: '0px',
        xs: '2px',
        sm: '3px',
        DEFAULT: '4px',
        md: '4px',
        lg: '4px',
        xl: '4px',
        '2xl': '4px',
        full: '4px' // Override full to prevent accidental pill buttons
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'Helvetica',
          'Arial',
          'sans-serif'
        ],
        mono: [
          '"SF Mono"',
          'ui-monospace',
          'Menlo',
          'Monaco',
          'Consolas',
          '"Liberation Mono"',
          'monospace'
        ]
      }
    },
  },
  plugins: [],
}
