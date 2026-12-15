/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          yellow: '#FFC107',
          orange: '#FF9800',
          dark: '#FF6B00',
        },
        ink: {
          black: '#0F0F0F',
          soft: '#1A1A1A',
        },
        bg: '#FAFAFA',
        card: '#FFFFFF',
        surface: '#F4F4F5',
        'surface-dark': '#222225',
        'text-primary': '#0F0F0F',
        'text-secondary': '#6B6B6B',
        'text-tertiary': '#9E9E9E',
        success: '#10B981',
        warning: '#F59E0B',
        danger: '#EF4444',
        info: '#3B82F6',
        purple: '#8B5CF6',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}