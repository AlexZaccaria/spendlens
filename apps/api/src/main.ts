import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Tenancy } from './accounts/tenancy.ts';
import { createApp } from './app.ts';

const port = Number(process.env['PORT'] ?? 4300);
const host = process.env['HOST'] ?? '127.0.0.1';
const tenancy = Tenancy.open();
const app = createApp(tenancy, { log: process.env['NODE_ENV'] !== 'test' });

// Expired demo copies and sessions are deleted every hour.
const sweeper = setInterval(() => tenancy.sweep(), 3_600_000);
sweeper.unref();

// In production the API also serves the built Angular app, so one process runs everything.
const webRoot = resolve(import.meta.dirname, '../../web/dist/web/browser');
if (existsSync(webRoot)) {
  app.use('/*', serveStatic({ root: webRoot }));
  // Read on every navigation, not once at startup: after a rebuild a cached copy would point at
  // bundles that no longer exist. A missing file (a path with an extension) is a 404, not the
  // app's HTML served as a script.
  app.get('*', (c) => {
    if (c.req.path.startsWith('/api/') || /\.\w+$/.test(c.req.path)) return c.notFound();
    try {
      return c.html(readFileSync(resolve(webRoot, 'index.html'), 'utf8'));
    } catch {
      // index.html is briefly absent while the web app is being rebuilt.
      return c.text('Web app unavailable', 503);
    }
  });
}

const server = serve({ fetch: app.fetch, port, hostname: host }, (info) => {
  console.log(`Spendlens API on http://${info.address}:${info.port}${existsSync(webRoot) ? ' (serving the web app)' : ''}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    clearInterval(sweeper);
    server.close();
    tenancy.close();
    process.exit(0);
  });
}
