import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * "npm run dev" keeps data in the browser and runs no server. The AI features still need one, because keys must not reach
 * the browser, so the dev server answers /api/ai itself. It is loaded on the first request.
 */
function aiWithoutServer() {
  let app;
  return {
    name: 'testdeck-ai',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.envDir || process.cwd(), '');
      if ((process.env.VITE_API_MODE || env.VITE_API_MODE) === 'http') return;
      server.middlewares.use('/api/ai', async (req, res, next) => {
        try {
          if (!app) {
            ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'AI_FORMATTING', 'AI_MODEL', 'AI_LOCAL_MODEL', 'OLLAMA_URL'].forEach((k) => { if (env[k]) process.env[k] ??= env[k]; });
            const { createAiApp } = await import(new URL('./server/aiOnly.ts', import.meta.url).href);
            app = createAiApp();
          }
          app(req, res, next);
        } catch (e) { next(e); }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), aiWithoutServer()],
  server: {
    port: 5173,
    // Used only when VITE_API_MODE=http. Points at the Express server in /server.
    proxy: { '/api': 'http://127.0.0.1:4000' },
  },
  // Prepared when the dev server starts. Found during an upload instead, they would reload the page or stall the first import.
  optimizeDeps: { include: ['xlsx', 'mammoth', 'papaparse', 'react-dropzone', 'exceljs', 'jszip', 'jspdf', 'jspdf-autotable'] },
  // ExcelJS and Recharts are loaded on demand, so their size does not affect first load.
  build: { chunkSizeWarningLimit: 1100 },
});
