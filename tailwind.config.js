/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: {
          DEFAULT: 'var(--surface)',
          2: 'var(--surface-2)',
        },
        border: 'var(--border)',
        text: {
          DEFAULT: 'var(--text)',
          muted: 'var(--text-muted)',
        },
        muted: 'var(--text-muted)',
        primary: {
          DEFAULT: 'var(--primary)',
          hover: 'var(--primary-hover)',
          soft: 'var(--primary-soft)',
          border: 'var(--primary-border)',
        },
        accent: 'var(--accent)',
        gold: {
          DEFAULT: 'var(--accent)',
          soft: 'var(--gold-soft)',
          border: 'var(--gold-border)',
        },
        evidence: {
          verified: 'var(--verified)',
          partial: 'var(--partial)',
          conflicting: 'var(--conflicting)',
          unknown: 'var(--unknown)',
        },
        scrim: 'var(--scrim)',
      },
      borderColor: {
        DEFAULT: 'var(--border)',
      },
      boxShadow: {
        'glow-primary': 'var(--glow-primary)',
        'glow-gold': 'var(--glow-gold)',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      keyframes: {
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'roll-words': {
          '0%': { transform: 'translateY(0)' },
          '100%': { transform: 'translateY(-50%)' },
        },
        'dunk-flight': {
          '0%': { left: '6%', top: '58%', transform: 'rotate(-8deg) scale(1)', opacity: '1' },
          '45%': { left: '40%', top: '8%', transform: 'rotate(140deg) scale(0.85)' },
          '75%': { left: '72%', top: '18%', transform: 'rotate(290deg) scale(0.7)' },
          '100%': {
            left: '84%',
            top: '32%',
            transform: 'rotate(360deg) scale(0.55)',
            opacity: '0',
          },
        },
        'dunk-fade': {
          '0%': { left: '6%', top: '58%', opacity: '1' },
          '100%': { left: '84%', top: '32%', opacity: '0' },
        },
        'dunk-bounce': {
          '0%': { left: '84%', top: '32%', transform: 'rotate(360deg)', opacity: '1' },
          '40%': { left: '66%', top: '14%', transform: 'rotate(300deg) scale(0.8)' },
          '100%': { left: '56%', top: '64%', transform: 'rotate(220deg) scale(0.9)', opacity: '0' },
        },
        'net-sway': {
          '0%, 100%': { transform: 'skewX(0deg)' },
          '30%': { transform: 'skewX(-8deg)' },
          '60%': { transform: 'skewX(6deg)' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'translateY(6px) scale(0.9)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '0.35', transform: 'scale(0.94)' },
          '50%': { opacity: '0.8', transform: 'scale(1.06)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-18px)' },
        },
        'slide-fade': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'workflow-pulse': {
          '0%': { left: '0%' },
          '100%': { left: '100%' },
        },
        'workflow-node': {
          '0%, 10%': {
            backgroundColor: 'var(--primary)',
            borderColor: 'var(--primary)',
            boxShadow: '0 0 12px var(--primary-border)',
          },
          '18%, 100%': {
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            boxShadow: 'none',
          },
        },
      },
      animation: {
        'toast-in': 'toast-in 150ms ease-out',
        'roll-words': 'roll-words 4s linear infinite',
        'dunk-flight': 'dunk-flight 900ms cubic-bezier(0.33, 0, 0.66, 1) forwards',
        'dunk-fade': 'dunk-fade 250ms ease-out forwards',
        'dunk-bounce': 'dunk-bounce 600ms ease-in forwards',
        'net-sway': 'net-sway 400ms ease-out',
        'pop-in': 'pop-in 200ms ease-out',
        'fade-up': 'fade-up 600ms cubic-bezier(0.16, 1, 0.3, 1) both',
        shimmer: 'shimmer 7s linear infinite',
        'pulse-soft': 'pulse-soft 3s ease-in-out infinite',
        float: 'float 12s ease-in-out infinite',
        'slide-fade': 'slide-fade 400ms ease-out',
        'workflow-pulse': 'workflow-pulse 6s linear infinite',
        'workflow-node': 'workflow-node 6s linear infinite',
      },
    },
  },
  plugins: [],
}
