/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/**/*.{js,ts,jsx,tsx,html}'],
  theme: {
    extend: {
      colors: {
        // Each token reads from a CSS variable (set at runtime by
        // ThemeService whenever the color theme changes) with the original
        // hardcoded hex kept as a fallback, so the app looks identical to
        // before until a theme is actually applied.
        background: 'var(--ide-background, #1B1B1B)',
        sidebar: 'var(--ide-sidebar, #252526)',
        topbar: 'var(--ide-topbar, #2D2D30)',
        card: 'var(--ide-card, #2A2D2E)',
        border: 'var(--ide-border, #3C3C3C)',
        primary: 'var(--ide-primary, #FFFFFF)',
        secondary: 'var(--ide-secondary, #A0A0A0)',
        btn: 'var(--ide-btn, #2D2D30)',
        'btn-hover': 'var(--ide-btn-hover, #3A3D41)',
        accent: 'var(--ide-accent, #4B5563)',
        success: 'var(--ide-success, #4CAF50)'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif']
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' }
        },
        slideDown: {
          '0%': { opacity: '1', transform: 'translateY(0)' },
          '100%': { opacity: '0', transform: 'translateY(8px)' }
        }
      },
      animation: {
        fadeIn: 'fadeIn 0.6s ease-out forwards',
        slideUp: 'slideUp 0.22s ease-out forwards',
        slideDown: 'slideDown 0.16s ease-in forwards'
      }
    }
  },
  plugins: []
};
