import { Server } from '@hocuspocus/server';
import { Database } from '@hocuspocus/extension-database';
import { Redis } from '@hocuspocus/extension-redis';
import IORedis from 'ioredis';
import { pool } from '../db/pool';

export function buildHocuspocusServer() {
  const redisUrl = process.env.REDIS_URL;

  const extensions: any[] = [
    // Persist Yjs binary CRDT snapshots into PostgreSQL
    new Database({
      fetch: async ({ documentName }) => {
        const res = await pool.query('SELECT yjs_state FROM documents WHERE id = $1', [
          documentName,
        ]);
        if (res.rows.length > 0 && res.rows[0].yjs_state) {
          return new Uint8Array(res.rows[0].yjs_state);
        }
        return null;
      },
      store: async ({ documentName, state }) => {
        await pool.query(
          `
          INSERT INTO documents (id, yjs_state, updated_at)
          VALUES ($1, $2, NOW())
          ON CONFLICT (id)
          DO UPDATE SET yjs_state = EXCLUDED.yjs_state, updated_at = NOW()
          `,
          [documentName, Buffer.from(state)]
        );
      },
    }),
  ];

  // Enable Redis Pub/Sub extension for horizontal multi-replica sync on Railway
  if (redisUrl) {
    extensions.push(
      new Redis({
        host: '',
        port: 0,
        createClient: () => new IORedis(redisUrl, { maxRetriesPerRequest: null }),
      })
    );
  }

  return Server.configure({
    name: 'collab-docs-hocuspocus',
    debounce: 1500,
    maxDebounce: 8000,
    extensions,
  });
}
