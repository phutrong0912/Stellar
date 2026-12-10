import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Resolve dependencies such as React's CommonJS entry points without scanning
// the Windows user profile, which can be unreadable in restricted workspaces.
const windowsDependencyResolver = {
  name: 'windows-dependency-resolver',
  setup(build) {
    build.onResolve({ filter: /^\./ }, ({ importer, kind, path }) => {
      if (kind !== 'require-call' || !/[/\\]node_modules[/\\]/.test(importer)) return;
      return { path: createRequire(importer).resolve(path) };
    });
  },
};

async function chooseWebPort(apiPort) {
  for (let port = 3000; port <= 65535; port++) {
    if (port === apiPort) continue;
    const available = await new Promise((resolve, reject) => {
      const listener = createServer();
      listener.once('error', (error) => error.code === 'EADDRINUSE' ? resolve(false) : reject(error));
      listener.listen(port, '127.0.0.1', () => listener.close(() => resolve(true)));
    });
    if (available) return port;
  }
  throw new Error('Không còn cổng trống cho Web.');
}

export default defineConfig(async ({ mode, command, isPreview }) => {
  const env = loadEnv(mode, '../..', '');
  const apiOrigin = env.WEB_ORIGIN || 'http://localhost:3000';
  const apiPort = Number(env.PORT || 3001);
  const webPort = command === 'serve' && !isPreview ? await chooseWebPort(apiPort) : 3000;
  return {
    envDir: '../..',
    plugins: [react()],
    optimizeDeps: process.platform === 'win32'
      ? { esbuildOptions: { plugins: [windowsDependencyResolver] } }
      : undefined,
    server: {
      port: webPort,
      strictPort: true,
      host: '127.0.0.1',
      proxy: {
        '/v1': {
          target: 'http://127.0.0.1:' + apiPort,
          configure(proxy) {
            // Keep the API origin check working if Vite picks another local port.
            proxy.on('proxyReq', (upstream, incoming) => {
              const host = incoming.headers.host;
              if (host && /^(localhost|127\.0\.0\.1):\d+$/.test(host) && incoming.headers.origin === 'http://' + host) {
                upstream.setHeader('Origin', apiOrigin);
              }
            });
          },
        },
      },
    },
  };
});
