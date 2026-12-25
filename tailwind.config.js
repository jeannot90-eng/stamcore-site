/** Tailwind-config voor de gecompileerde CSS (vervangt de CDN-versie). */
module.exports = {
  content: {
    files: ['./*.html', './kennis/*.html', './templates/**/*.html', './seo/templates/{article,kennis-index,lokaal}.html', './seo/scripts/*.mjs'],
    // De inline CSS (gezet door seo/scripts/build.mjs) niet scannen, anders verandert de CSS bij elke build.
    transform: { html: (src) => src.replace(/<!-- css:app -->[\s\S]*?<!-- \/css:app -->/g, '') },
  },
  theme: {
    extend: {
      fontFamily: {
        sans: ['Figtree', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Bricolage', 'Figtree', 'sans-serif'],
      },
      colors: { electric: { 400: '#38bdf8', 500: '#0ea5e9', 600: '#0284c7', 700: '#0279bb' } },
    },
  },
};
