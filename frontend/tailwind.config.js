/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        midnight: '#27243A',
        deep: '#1C1A2B',
        indigo: '#625B91',
        darkindigo: '#49436F',
        lavender: '#A9A3C9',
        softlavender: '#C8C3DD',
        cloud: '#EAE8F2',
        pale: '#F4F2F8',
        rose: '#D3B7C7',
        rosemist: '#F1E7ED',
        charcoal: '#292832',
        muted: '#777583',
        border: '#DDD9E7',
        success: '#28845E',
        warning: '#D99A35',
        error: '#C83D50',
        information: '#3979B8',
      },
      fontFamily: {
        heading: ['Manrope', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
      },
      boxShadow: {
        card: '0 6px 20px rgba(39,36,58,.06)',
      },
    },
  },
  plugins: [],
}
