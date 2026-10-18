/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js}'],
  theme: {
    extend: {
      colors: {
        // Minimarket Parque de Príncipes: azul del logo (#2F3172) + dorado de la corona.
        // Se mantienen los nombres de clase de CEKETO (teal, brand-*, keto-*, ck-*) para no tocar cada pantalla.
        teal: {
          DEFAULT: '#2F3172',
          light: '#4A4D9C',
          dark: '#1B1E4E',
        },
        'brand-orange': '#8A6100',   // dorado oscuro: admite texto blanco (contraste 5,6:1)
        'brand-cream':  '#F4F5FA',
        'brand-green':  '#2F3172',
        'brand-purple': '#4A4D9C',
        keto: {
          orange: '#F2C14E',   // dorado de la corona (los botones llevan texto oscuro)
          purple: '#4A4D9C',
          green:  '#15803D',
          dark:   '#12142E',
          cream:  '#F4F5FA',
        },
        ck: {
          verde:    '#2F3172',
          'verde-t': '#262961',
          naranja:  '#8A6100',
          'naranja-t': '#7A5600',
          'naranja-btn': '#8A6100',
          violeta:  '#4A4D9C',
          lima:     '#F2C14E',       // dorado: solo sobre fondos oscuros
          'lima-t': '#7A5600',
          salvia:   '#4A4D9C',
          crema:    '#F4F5FA',
          blanco:   '#FFFFFF',
          tinta:    '#12142E',
          profundo: '#1B1E4E',
          noche:    '#12153A',
          'lima-suave':    '#FDF5DF',
          'violeta-suave': '#EEEFF8',
          'naranja-suave': '#FBF1DC',
        },
        oro: '#F2C14E',
      },
      fontFamily: {
        // Panel admin con las tipografías de la tienda (antes Mirza + Comodo de cdnfonts)
        display: ['Poppins', 'sans-serif'],
        body: ['Poppins', 'system-ui', 'sans-serif'],
        // Tienda (marca): Cherione = logotipo y títulos, Comodo = slogan/etiquetas, Poppins = texto
        // Nombres propios ("CK …") para no pisar la 'Comodo' de cdnfonts que usa el admin
        marca:    ['Poppins', 'sans-serif'],
        etiqueta: ['Poppins', 'sans-serif'],
        texto:    ['Poppins', 'system-ui', 'sans-serif'],
      },
      animation: {
        'fade-in-up': 'fadeInUp 0.8s ease forwards',
        'fade-in': 'fadeIn 1s ease forwards',
        'slide-in-left': 'slideInLeft 0.8s ease forwards',
        'slide-in-right': 'slideInRight 0.8s ease forwards',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'gradient-shift': 'gradientShift 6s ease infinite',
      },
      keyframes: {
        fadeInUp: {
          '0%': { opacity: '0', transform: 'translateY(40px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideInLeft: {
          '0%': { opacity: '0', transform: 'translateX(-60px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(60px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        gradientShift: {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
      },
    },
  },
  plugins: [],
}
