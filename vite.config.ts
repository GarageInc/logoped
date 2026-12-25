import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { handleCabinetApi } from './functions/cabinetApi.js';

const githubPages = process.env.GITHUB_PAGES === '1';

function requestHeaders(input: NodeJS.Dict<string | string[]>): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(input)) {
    if (!value || key === 'host' || key === 'connection') continue;
    if (Array.isArray(value)) value.forEach((item) => headers.append(key, item));
    else headers.set(key, value);
  }
  return headers;
}

async function writeNodeResponse(res: import('http').ServerResponse, response: Response) {
  res.statusCode = response.status;
  const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  if (cookies.length) res.setHeader('set-cookie', cookies);
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') return;
    res.setHeader(key, value);
  });
  res.end(Buffer.from(await response.arrayBuffer()));
}

function attachCabinetApi(env: Record<string, string>) {
  return async (req: import('http').IncomingMessage, res: import('http').ServerResponse, next: () => void) => {
    if (!req.url?.startsWith('/api/')) {
      next();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const body = Buffer.concat(chunks);
    const request = new Request(`http://127.0.0.1${req.url}`, {
      method: req.method,
      headers: requestHeaders(req.headers),
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
    });
    const response = await handleCabinetApi(request, env);
    await writeNodeResponse(res, response);
  };
}

function cabinetApiPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'cabinet-api',
    configureServer(server) {
      server.middlewares.use(attachCabinetApi(env));
    },
    configurePreviewServer(server) {
      server.middlewares.use(attachCabinetApi(env));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), cabinetApiPlugin(env)],
    envPrefix: 'VITE_',
    base: githubPages ? '/logoped/' : '/',
    server: {
      port: 5174,
    },
  };
});
