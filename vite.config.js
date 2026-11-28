import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const pages = [
  'profile',
  'laptops',
  'compare',
  'ai-education',
  'battery',
  'recommendations',
  'results',
];

const sourcePages = new Map(pages.map((page) => [page, `src/pages/${page}/index.html`]));
const publicPages = new Map(pages.map((page) => [page, `${page}/index.html`]));

function servePageRoutes(entries) {
  return (request, _response, next) => {
    const url = new URL(request.url, 'http://localhost');
    const route = url.pathname.slice(1).replace(/\/(?:index\.html)?$/, '');
    const entry = entries.get(route);
    if (entry) request.url = `/${entry}${url.search}`;
    next();
  };
}

export default defineConfig({
  appType: 'mpa',
  build: {
    rolldownOptions: {
      input: ['index.html', ...sourcePages.values()].map((file) => resolve(import.meta.dirname, file)),
    },
  },
  plugins: [
    {
      name: 'arena-page-routes',
      enforce: 'post',
      configureServer(server) {
        server.middlewares.use(servePageRoutes(sourcePages));
      },
      configurePreviewServer(server) {
        server.middlewares.use(servePageRoutes(publicPages));
      },
      generateBundle: {
        order: 'post',
        handler(_options, bundle) {
          // The source pages live in src, while the built site keeps its existing public URLs.
          for (const [route, source] of sourcePages) {
            const html = bundle[source];
            if (!html || html.type !== 'asset') this.error(`Missing built page ${source}`);
            const destination = publicPages.get(route);
            delete bundle[source];
            this.emitFile({ type: 'asset', fileName: destination, source: html.source });
          }
        },
      },
    },
  ],
});
