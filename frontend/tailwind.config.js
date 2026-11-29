/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        medical: {
          50: '#f0f7ff',
          100: '#e0efff',
          200: '#badcff',
          300: '#7dc0ff',
          400: '#38a1ff',
          500: '#0d82f2',
          600: '#0266cf',
          700: '#0351a7',
          800: '#07458a',
          900: '#0c3b72',
        },
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        fadeInUp: {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
      },
      animation: {
        float: 'float 4s ease-in-out infinite',
        'fade-in-up': 'fadeInUp 0.5s ease-out forwards',
        'pulse-soft': 'pulseSoft 2.5s ease-in-out infinite',
      },
      boxShadow: {
        'medical-sm': '0 2px 10px -2px rgba(2, 102, 207, 0.08)',
        'medical-md': '0 10px 30px -8px rgba(2, 102, 207, 0.14)',
        'medical-lg': '0 20px 45px -12px rgba(2, 102, 207, 0.2)',
      },
    },
  },
  plugins: [],
};
