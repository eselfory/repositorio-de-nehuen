/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ink: '#17201c',
        paper: '#f7f5ef',
        brand: {
          500: '#0f766e',
          600: '#0b645d',
          700: '#094f49'
        }
      },
      boxShadow: {
        soft: '0 10px 30px rgba(23, 32, 28, 0.08)'
      }
    }
  },
  plugins: []
}
