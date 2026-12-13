import path from 'path';
import express from 'express';
import expressWebSocket from 'express-ws';
import cors from 'cors';
import dotenv from 'dotenv';
import { v4 as uuidv4 } from 'uuid';
import { initDatabase, pool } from './db/pool';
import { createRedisClient } from './redis/client';
import { buildHocuspocusServer } from './collaboration/hocuspocus';
import uploadsRouter from './routes/uploads';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const { app } = expressWebSocket(express());

app.use(cors());
app.use(express.json());

// Redis client for caching document metadata & active presence counts
const redis = createRedisClient();

// Hocuspocus CRDT server for real-time collaborative editing
const hocuspocus = buildHocuspocusServer();

// Health check endpoint required for Railway zero-downtime deployments
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    const redisPing = await redis.ping();
    res.status(200).json({
      status: 'ok',
      postgres: 'connected',
      redis: redisPing === 'PONG' ? 'connected' : 'degraded',
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(503).json({
      status: 'error',
      message: err.message,
    });
  }
});

// List recent documents (cached briefly in Redis)
app.get('/api/documents', async (_req, res) => {
  try {
    const cached = await redis.get('docs:recent');
    if (cached) {
      return res.json(JSON.parse(cached));
    }

    const result = await pool.query(
      'SELECT id, title, created_at, updated_at FROM documents ORDER BY updated_at DESC LIMIT 50'
    );
    await redis.setex('docs:recent', 10, JSON.stringify(result.rows));
    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Create a new document
app.post('/api/documents', async (req, res) => {
  try {
    const id = uuidv4();
    const title = (req.body?.title || 'Untitled Document').trim();
    const result = await pool.query(
      'INSERT INTO documents (id, title) VALUES ($1, $2) RETURNING id, title, created_at, updated_at',
      [id, title]
    );
    await redis.del('docs:recent');
    res.status(201).json(result.rows[0]);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Get single document metadata
app.get('/api/documents/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, title, created_at, updated_at FROM documents WHERE id = $1',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }
    res.json(result.rows[0]);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Update document title
app.patch('/api/documents/:id', async (req, res) => {
  try {
    const title = (req.body?.title || 'Untitled Document').trim();
    const result = await pool.query(
      'UPDATE documents SET title = $1, updated_at = NOW() WHERE id = $2 RETURNING id, title, updated_at',
      [title, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }
    await redis.del('docs:recent');
    res.json(result.rows[0]);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// File upload & persistent attachment routes
app.use('/api', uploadsRouter);

// WebSocket upgrade route for Yjs / Hocuspocus real-time sync
app.ws('/collaboration/:documentName', (websocket, request) => {
  hocuspocus.handleConnection(websocket, request, {
    documentName: request.params.documentName,
  });
});

// Serve built React SPA in production
if (process.env.NODE_ENV === 'production') {
  const clientDist = path.join(__dirname, '../client');
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

async function start() {
  await initDatabase();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
