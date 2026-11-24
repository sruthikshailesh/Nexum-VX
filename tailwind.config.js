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
          3: 'var(--surface-3)',
        },
        border: {
          DEFAULT: 'var(--border)',
          strong: 'var(--border-strong)',
          field: 'var(--border-field)',
        },
        text: {
          DEFAULT: 'var(--text)',
          muted: 'var(--text-muted)',
          faint: 'var(--text-faint)',
        },
        muted: 'var(--text-muted)',
        faint: 'var(--text-faint)',
        primary: {
          DEFAULT: 'var(--primary)',
          hover: 'var(--primary-hover)',
          press: 'var(--primary-press)',
          soft: 'var(--primary-soft)',
          fill: 'var(--primary-fill)',
          border: 'var(--primary-border)',
        },
        gold: {
          DEFAULT: 'var(--gold)',
          bright: 'var(--gold-bright)',
          soft: 'var(--gold-soft)',
          border: 'var(--gold-border)',
        },
        accent: 'var(--gold)',
        evidence: {
          verified: {
            DEFAULT: 'var(--verified)',
            soft: 'var(--verified-soft)',
            border: 'var(--verified-border)',
          },
          partial: {
            DEFAULT: 'var(--partial)',
            soft: 'var(--partial-soft)',
            border: 'var(--partial-border)',
          },
          conflicting: {
            DEFAULT: 'var(--conflicting)',
            soft: 'var(--conflicting-soft)',
            border: 'var(--conflicting-border)',
          },
          unknown: {
            DEFAULT: 'var(--unknown)',
            soft: 'var(--unknown-soft)',
            border: 'var(--unknown-border)',
          },
        },
        scrim: 'var(--scrim)',
        highlight: 'var(--highlight)',
        glass: 'var(--glass)',
        'glass-soft': 'var(--glass-soft)',
      },
      borderColor: {
        DEFAULT: 'var(--border)',
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
      },
      boxShadow: {
        e1: 'var(--elevation-1)',
        e2: 'var(--elevation-2)',
        e3: 'var(--elevation-3)',
        'glow-primary': 'var(--glow-primary)',
        'glow-gold': 'var(--glow-gold)',
        'glow-gold-strong': 'var(--gold-glow)',
      },
      backgroundImage: {
        'gold-gradient': 'var(--gold-gradient)',
      },
      zIndex: {
        sticky: 'var(--z-sticky)',
        sidebar: 'var(--z-sidebar)',
        dropdown: 'var(--z-dropdown)',
        drawer: 'var(--z-drawer)',
        modal: 'var(--z-modal)',
        palette: 'var(--z-palette)',
        toast: 'var(--z-toast)',
      },
      fontSize: {
        display: ['var(--text-display-size)', { lineHeight: 'var(--text-display-line)' }],
        h1: ['var(--text-h1-size)', { lineHeight: 'var(--text-h1-line)' }],
        h2: ['var(--text-h2-size)', { lineHeight: 'var(--text-h2-line)' }],
        h3: ['var(--text-h3-size)', { lineHeight: 'var(--text-h3-line)' }],
        body: ['var(--text-body-size)', { lineHeight: 'var(--text-body-line)' }],
        small: ['var(--text-small-size)', { lineHeight: 'var(--text-small-line)' }],
        eyebrow: [
          'var(--text-eyebrow-size)',
          { lineHeight: '1.2', letterSpacing: 'var(--text-eyebrow-tracking)' },
        ],
        fine: ['var(--text-fine-size)', { lineHeight: 'var(--text-fine-line)' }],
        micro: ['var(--text-micro-size)', { lineHeight: 'var(--text-micro-line)' }],
        nano: ['var(--text-nano-size)', { lineHeight: 'var(--text-nano-line)' }],
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      transitionTimingFunction: {
        nexum: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
      transitionDuration: {
        120: '120ms',
        180: '180ms',
        280: '280ms',
        480: '480ms',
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
        'modal-in': {
          from: { opacity: '0', transform: 'scale(0.98)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        'drawer-in-right': {
          from: { opacity: '0.4', transform: 'translateX(24px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        'drawer-in-left': {
          from: { opacity: '0.4', transform: 'translateX(-24px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        'toast-progress': {
          from: { transform: 'scaleX(1)' },
          to: { transform: 'scaleX(0)' },
        },
        'activity-sweep': {
          '0%': { backgroundPosition: '0% 50%' },
          '100%': { backgroundPosition: '200% 50%' },
        },
        'gold-glint': {
          '0%': { transform: 'translateX(-120%) skewX(-18deg)', opacity: '0' },
          '30%': { opacity: '0.5' },
          '100%': { transform: 'translateX(220%) skewX(-18deg)', opacity: '0' },
        },
        'aurora-drift': {
          '0%, 100%': { transform: 'translate3d(-2%, -1%, 0) scale(1)' },
          '50%': { transform: 'translate3d(3%, 2%, 0) scale(1.06)' },
        },
        'sparkle-out': {
          '0%': { opacity: '1', transform: 'translate(0, 0) scale(1)' },
          '100%': { opacity: '0', transform: 'translate(var(--spark-x), var(--spark-y)) scale(0.2)' },
        },
      },
      animation: {
        'toast-in': 'toast-in 320ms cubic-bezier(0.18, 1.02, 0.26, 1)',
        'roll-words': 'roll-words 4s linear infinite',
        'dunk-flight': 'dunk-flight 900ms cubic-bezier(0.33, 0, 0.66, 1) forwards',
        'dunk-fade': 'dunk-fade 250ms ease-out forwards',
        'dunk-bounce': 'dunk-bounce 600ms ease-in forwards',
        'net-sway': 'net-sway 400ms ease-out',
        'pop-in': 'pop-in 260ms cubic-bezier(0.18, 1.02, 0.26, 1) both',
        'fade-up': 'fade-up 600ms cubic-bezier(0.16, 1, 0.3, 1) both',
        shimmer: 'shimmer 7s linear infinite',
        'pulse-soft': 'pulse-soft 3s ease-in-out infinite',
        float: 'float 12s ease-in-out infinite',
        'slide-fade': 'slide-fade 400ms ease-out',
        'workflow-pulse': 'workflow-pulse 6s linear infinite',
        'workflow-node': 'workflow-node 6s linear infinite',
        'shimmer-fast': 'shimmer 1.6s linear infinite',
        'modal-in': 'modal-in 260ms cubic-bezier(0.18, 1.02, 0.26, 1) both',
        'drawer-in-right': 'drawer-in-right 360ms cubic-bezier(0.18, 1.02, 0.26, 1) both',
        'drawer-in-left': 'drawer-in-left 360ms cubic-bezier(0.18, 1.02, 0.26, 1) both',
        'toast-progress': 'toast-progress linear forwards',
        'activity-sweep': 'activity-sweep 1.1s linear infinite',
        'gold-glint': 'gold-glint 600ms ease-out',
        'aurora-drift': 'aurora-drift 26s ease-in-out infinite',
        'sparkle-out': 'sparkle-out 600ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
      },
    },
  },
  plugins: [],
}
