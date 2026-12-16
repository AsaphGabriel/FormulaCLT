import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function swAutoCacheBustPlugin(): Plugin {
  return {
    name: 'sw-auto-cache-bust',
    closeBundle() {
      const swPath = path.resolve(__dirname, 'dist/sw.js');
      if (!fs.existsSync(swPath)) return;
      const sha = (process.env.GITHUB_SHA ?? '').slice(0, 7);
      const buildId = sha ? `${sha}-${Date.now()}` : `local-${Date.now()}`;
      const content = fs.readFileSync(swPath, 'utf-8');
      fs.writeFileSync(swPath, content.replace(/__BUILD_VERSION__/g, buildId), 'utf-8');
    },
  };
}

export default defineConfig({
  plugins: [react(), swAutoCacheBustPlugin()],
  base: process.env.GITHUB_ACTIONS ? '/FormulaCLT/' : '/',
  optimizeDeps: {
    include: ['sql.js'],
  },
  build: {
    target: 'es2022',
  },
});
