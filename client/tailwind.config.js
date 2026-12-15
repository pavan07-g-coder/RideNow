/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#070C17',
          900: '#0B1220',
          800: '#111C30',
          700: '#1A2942',
          600: '#243757',
        },
        brand: {
          500: '#2563EB',
          400: '#3B82F6',
          300: '#38BDF8',
        },
        surface: {
          light: '#F5F7FB',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
