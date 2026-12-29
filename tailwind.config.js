/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html'],
  theme: {
    extend: {
      fontFamily: { serif: ['"Playfair Display"', 'serif'], sans: ['"Alegreya Sans"', 'sans-serif'] },
      colors: { gold: '#f5c76b', holly: '#c8102e', pine: '#1f6f43', night: '#0b1028' },
    },
  },
};
