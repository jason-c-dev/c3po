import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';

import instancesRouter from './routes/instances.js';
import sessionsRouter from './routes/sessions.js';
import settingsRouter from './routes/settings.js';
import artifactsRouter from './routes/artifacts.js';
import globalRouter from './routes/global.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// API routes
app.use('/api/instances', instancesRouter);
app.use('/api/sessions', sessionsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/artifacts', artifactsRouter);
app.use('/api/global', globalRouter);

// Serve the built client assets (always — the CLI runs the built server)
const clientDist = path.resolve(__dirname, '../../client');
app.use(express.static(clientDist));

// SPA fallback — serve index.html for any non-API route
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

/**
 * Start the Express server, binding to 127.0.0.1 only for security.
 * Returns the http.Server instance for programmatic control.
 */
export function startServer(port: number): http.Server {
  const server = app.listen(port, '127.0.0.1', () => {
    console.log(`C3PO server listening on http://127.0.0.1:${port}`);
  });
  return server;
}
