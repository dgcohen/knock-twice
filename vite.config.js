import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Two builds from the same source:
//   vite build              the site, as separate files, for GitHub Pages
//   vite build --mode app   one self-contained .html, for the phone app to carry
export default defineConfig(({ mode }) => {
  const forApp = mode === 'app';
  return {
    // './' makes every link in the built page relative, so the same build works
    // at the root of a domain and at https://you.github.io/any-repo-name/.
    base: './',
    publicDir: forApp ? false : 'public',
    plugins: forApp ? [viteSingleFile(), {
      // The app has its own icon and name, so these links would lead nowhere.
      name: 'drop-page-links',
      transformIndexHtml: (html) => html.replace(/\s*<link rel="(icon|manifest|apple-touch-icon)"[^>]*>/g, ''),
    }] : [],
    build: { chunkSizeWarningLimit: 900 }, // three.js is most of the bundle
    test: { testTimeout: 120000, include: ['test/**/*.test.js'] },
  };
});
