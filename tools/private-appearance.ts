import {lstatSync, readFileSync, realpathSync} from 'node:fs';
import {relative, resolve} from 'node:path';
import type {Plugin} from 'vite';
import assets from '../shared/honor-appearance-assets.json' with {type: 'json'};

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function privateAppearance(root: string): Plugin {
  return {
    name: 'qb-private-appearance',
    apply: (_config, {command, mode, isPreview}) => command === 'serve' && mode === 'private' && !isPreview,
    configureServer(server) {
      const {host, https, middlewareMode} = server.config.server;
      if (middlewareMode || (host !== '127.0.0.1' && host !== '::1')) return;
      const pack = resolve(realpathSync(root), 'local/appearance-pack');
      const prefix = '/' + assets.route;
      const files = new Map<string, Buffer>();
      for (const {file, width, height} of Object.values(assets.images)) {
        const path = resolve(pack, file);
        try {
          if (relative(path, realpathSync(path))) continue;
          const stat = lstatSync(path);
          if (!stat.isFile() || stat.size > 256 * 1024) continue;
          const bytes = readFileSync(path);
          if (bytes.length >= 33 && bytes.subarray(0, 8).equals(pngSignature) &&
              bytes.toString('ascii', 12, 16) === 'IHDR' &&
              bytes.readUInt32BE(16) === width && bytes.readUInt32BE(20) === height) {
            files.set(prefix + file, bytes);
          }
        } catch (error) {
          if (!(error instanceof Error && 'code' in error)) throw error;
          // Optional local resources can be missing or unreadable.
        }
      }
      server.middlewares.use((request, response, next) => {
        const url = request.url ?? '';
        if (!url.startsWith(prefix)) return next();
        const host = request.headers.host ?? '';
        const {origin, 'sec-fetch-site': site} = request.headers;
        if (!/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host) ||
            (origin && origin !== `${https ? 'https' : 'http'}://${host}`) ||
            (site && site !== 'same-origin' && site !== 'none')) {
          response.writeHead(403).end();
          return;
        }
        if (request.method !== 'GET') {
          response.writeHead(405, {Allow: 'GET'}).end();
          return;
        }
        const bytes = files.get(url);
        if (!bytes) {
          response.writeHead(404).end();
          return;
        }
        response.writeHead(200, {
          'Content-Type': 'image/png',
          'Content-Length': bytes.length,
          'Cache-Control': 'private, max-age=0',
          'X-Content-Type-Options': 'nosniff',
          'Cross-Origin-Resource-Policy': 'same-origin',
        }).end(bytes);
      });
    },
  };
}
