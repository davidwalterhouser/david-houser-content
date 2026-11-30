/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // flo: deep forest green — readable on light backgrounds, still the brand accent
        flo: '#4A8400',
        tan: '#9A7220',
        // stone-100 override: used throughout as heading text; must be dark in light mode
        stone: { 100: '#141208' },
        tac: {
          950: '#E8E7E1',  // sidebar / deepest surface
          900: '#F4F3ED',  // page background
          800: '#FFFFFF',  // card background
          750: '#F0EFE9',  // inner card secondary
          700: '#E6E4DC',  // dividers / inner borders
          650: '#DAD8CF',
          600: '#CCCABF',  // visible borders
          500: '#B2B0A2',
          400: '#8C8A7A',  // placeholder / disabled text
          300: '#686658',  // muted text
          200: '#484536',  // secondary text
          100: '#282516',  // body text
          50:  '#131108',  // darkest headings
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      backgroundImage: {
        'hex-dots': `
          radial-gradient(circle, rgba(74,132,0,0.08) 1px, transparent 1px),
          radial-gradient(circle, rgba(74,132,0,0.04) 1px, transparent 1px)
        `,
        'hex-dots-tan': `
          radial-gradient(circle, rgba(154,114,32,0.09) 1px, transparent 1px),
          radial-gradient(circle, rgba(154,114,32,0.045) 1px, transparent 1px)
        `,
      },
      backgroundSize: {
        'hex': '28px 48px',
      },
      boxShadow: {
        'flo':    '0 0 20px rgba(74,132,0,0.12)',
        'flo-sm': '0 0 10px rgba(74,132,0,0.08)',
        'tan':    '0 0 20px rgba(154,114,32,0.10)',
      },
    },
  },
  plugins: [],
}
