import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { localHost, parseApiPort } from './shared/ports.ts';

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL('.', import.meta.url));
  const { API_PORT } = loadEnv(mode, root, 'API_PORT');
  const proxy = { '/api': `http://${localHost}:${parseApiPort(process.env.API_PORT ?? API_PORT)}` };
  return {
    root: fileURLToPath(new URL('./frontend/', import.meta.url)),
    plugins: [react(), tailwind()],
    server: { host: localHost, port: 5173, strictPort: true, proxy },
  };
});
