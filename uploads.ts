import fs from 'fs';
import path from 'path';
import { Router, Request, Response } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../db/pool';
import { createRedisClient } from '../redis/client';

const router = Router();
const redis = createRedisClient();

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.memoryStorage();

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const upload = multer({
  storage,
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB max per file
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}`));
    }
  },
});

// List persistent attachments for a document
router.get('/documents/:docId/attachments', async (req: Request, res: Response) => {
  try {
    const cacheKey = `doc:${req.params.docId}:attachments`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return res.json(JSON.parse(cached));
    }

    const result = await pool.query(
      `SELECT id, document_id, original_name, mime_type, size_bytes, created_at
       FROM document_attachments
       WHERE document_id = $1
       ORDER BY created_at DESC`,
      [req.params.docId]
    );

    await redis.setex(cacheKey, 15, JSON.stringify(result.rows));
    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Upload and persist a file (stored in PostgreSQL BYTEA + optional disk mirror)
router.post(
  '/documents/:docId/attachments',
  upload.single('file'),
  async (req: Request, res: Response) => {
    try {
      const { docId } = req.params;

      const docCheck = await pool.query('SELECT id FROM documents WHERE id = $1', [docId]);
      if (docCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Document not found' });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded (field name must be "file")' });
      }

      const attachmentId = uuidv4();
      const ext = path.extname(req.file.originalname) || '';
      const storedFilename = `${attachmentId}${ext}`;
      const diskPath = path.join(UPLOAD_DIR, storedFilename);

      fs.writeFileSync(diskPath, req.file.buffer);

      const insertRes = await pool.query(
        `INSERT INTO document_attachments
          (id, document_id, original_name, stored_filename, mime_type, size_bytes, file_data)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, document_id, original_name, mime_type, size_bytes, created_at`,
        [
          attachmentId,
          docId,
          req.file.originalname,
          storedFilename,
          req.file.mimetype,
          req.file.size,
          req.file.buffer,
        ]
      );

      await pool.query('UPDATE documents SET updated_at = NOW() WHERE id = $1', [docId]);
      await redis.del(`doc:${docId}:attachments`);
      await redis.del('docs:recent');

      res.status(201).json(insertRes.rows[0]);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'File upload failed' });
    }
  }
);

// Download or view a persisted attachment
router.get('/attachments/:attachmentId', async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT original_name, mime_type, file_data
       FROM document_attachments
       WHERE id = $1`,
      [req.params.attachmentId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Attachment not found' });
    }

    const row = result.rows[0];
    res.setHeader('Content-Type', row.mime_type);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(row.original_name)}"`
    );
    res.send(Buffer.from(row.file_data));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Delete an attachment from PostgreSQL and disk
router.delete('/attachments/:attachmentId', async (req: Request, res: Response) => {
  try {
    const deleted = await pool.query(
      `DELETE FROM document_attachments
       WHERE id = $1
       RETURNING id, document_id, stored_filename`,
      [req.params.attachmentId]
    );

    if (deleted.rows.length === 0) {
      return res.status(404).json({ error: 'Attachment not found' });
    }

    const { document_id, stored_filename } = deleted.rows[0];
    const diskPath = path.join(UPLOAD_DIR, stored_filename);
    if (fs.existsSync(diskPath)) {
      fs.unlinkSync(diskPath);
    }

    await redis.del(`doc:${document_id}:attachments`);
    res.json({ deleted: true, id: req.params.attachmentId });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
