import {readFileSync, realpathSync, lstatSync} from 'node:fs';
import {resolve} from 'node:path';
import type {ViteDevServer} from 'vite';
import {expect, test, vi} from 'vitest';
import assets from '../shared/honor-appearance-assets.json' with {type: 'json'};
import {loadHonorAppearanceImages} from '../src/honor-appearance-images.js';
import {privateAppearance} from '../tools/private-appearance.js';

vi.mock('node:fs', {spy: true});

test('image overrides include only decoded art across all 13 keys and resolve at both game roots', async () => {
  expect(Object.keys(assets.images)).toHaveLength(13);
  for (const baseURI of ['http://127.0.0.1:5215/', 'http://127.0.0.1:38771/game/']) {
    const setProperty = vi.fn(), setAttribute = vi.fn();
    const page = {baseURI, documentElement: {style: {setProperty}, setAttribute}} as unknown as Document;
    const decode = vi.fn(async (url: string) => {
      if (url.endsWith('surface.png')) throw new Error('could not decode');
      if (url.endsWith('border.png')) return {width: 1, height: 1};
      if (url.endsWith('emblem.png')) return {width: 64, height: 64};
      return {width: 112, height: 160};
    });
    await loadHonorAppearanceImages(page, decode);
    expect(decode.mock.calls.flat()).toEqual(Object.values(assets.images).map(image => baseURI + assets.route + image.file));
    const decodedKeys = Object.entries(assets.images)
      .filter(([, asset]) => asset.width === 112 || asset.width === 64)
      .map(([key]) => key);
    expect(setAttribute.mock.calls).toEqual(decodedKeys.map(key => [`data-honor-png-${key}`, '']));
    expect(setProperty.mock.calls).toEqual(decodedKeys.map(key => [
      `--honor-png-${key}`,
      `url("${baseURI}${assets.route}${assets.images[key as keyof typeof assets.images].file}")`,
    ]));
  }
});

test('private dev mount serves only the allowlisted PNGs, never through a build hook', () => {
  const root = resolve('test-project');
  const files = new Map(Object.values(assets.images).map(({file, width, height}) => {
    const header = Buffer.alloc(33);
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(header);
    header.write('IHDR', 12);
    header.writeUInt32BE(width, 16);
    header.writeUInt32BE(height, 20);
    return [resolve(root, 'local/appearance-pack', file), header];
  }));
  vi.mocked(realpathSync).mockImplementation(path => String(path));
  vi.mocked(lstatSync).mockImplementation(() => ({isFile: () => true, size: 33}) as ReturnType<typeof lstatSync>);
  vi.mocked(readFileSync).mockImplementation(path => files.get(String(path))!);
  try {
    const middleware = vi.fn();
    const plugin = privateAppearance(root);
    const applies = plugin.apply as (config: unknown, env: unknown) => boolean;
    expect(applies({}, {command: 'serve', mode: 'private'})).toBe(true);
    expect(applies({}, {command: 'serve', mode: 'development'})).toBe(false);
    expect(applies({}, {command: 'build', mode: 'private'})).toBe(false);
    expect(plugin.generateBundle).toBeUndefined();
    const configure = plugin.configureServer as (server: ViteDevServer) => void;
    configure({config: {server: {host: '127.0.0.1'}}, middlewares: {use: middleware}} as unknown as ViteDevServer);
    const handler = middleware.mock.calls[0][0];
    const request = (file: string) => {
      const end = vi.fn<(body?: Buffer) => void>(), writeHead = vi.fn((_status: number) => ({end}));
      handler({url: '/' + assets.route + file, method: 'GET', headers: {host: '127.0.0.1:5215'}}, {writeHead}, vi.fn());
      return {code: writeHead.mock.calls[0][0], body: end.mock.calls[0][0]};
    };
    for (const {file} of Object.values(assets.images)) {
      expect(request(file)).toEqual({code: 200, body: files.get(resolve(root, 'local/appearance-pack', file))});
    }
    expect(request('extra.png').code).toBe(404);
    expect(request('frame/../card-back/shinra-inspired/card-back.png').code).toBe(404);
  } finally {
    vi.restoreAllMocks();
  }
});
