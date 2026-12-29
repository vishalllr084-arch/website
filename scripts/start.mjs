/** npm start: the server and the app together, with sign-in and the shared database. */
import net from 'node:net';

// The same address as npm run dev. At another one the browser cannot find the data it keeps for this one.
const PORT = Number(process.env.APP_PORT) || 5173;

const inUse = (host) => new Promise((resolve) => {
  const socket = net.connect({ port: PORT, host });
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
});

try {
  if ((await Promise.all(['127.0.0.1', '::1'].map(inUse))).includes(true)) {
    throw new Error(`TestDeck is already running at http://localhost:${PORT}, probably from "npm run dev".\nClose that window or press Ctrl+C in it, then run "npm start" again.`);
  }
  process.env.VITE_API_MODE = 'http';
  const { startServer } = await import('../server/index.ts');
  const { config } = await import('../server/config.ts');
  const { setupCode } = await startServer();
  const { createServer } = await import('vite');
  const app = await createServer({ server: { port: PORT, strictPort: true, proxy: { '/api': `http://127.0.0.1:${config.port}` } } });
  await app.listen();
  const address = `http://localhost:${PORT}`;
  console.log(setupCode
    ? `\nFirst start. Open this address to create your account:\n\n  ${address}/?setup=${setupCode}\n`
    : `\nTestDeck is ready: ${address}\n`);
} catch (e) {
  console.error(`\n${e.message}\n`);
  process.exit(1);
}
