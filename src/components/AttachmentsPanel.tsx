import React, { useEffect, useRef, useState } from 'react';
import { AttachmentItem } from '../types/document';
import { Paperclip, Upload, Trash2, ExternalLink, File } from 'lucide-react';

interface AttachmentsPanelProps {
  documentId: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AttachmentsPanel: React.FC<AttachmentsPanelProps> = ({ documentId }) => {
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const apiBase = import.meta.env.VITE_API_URL || '';

  const loadAttachments = async () => {
    try {
      const res = await fetch(`${apiBase}/api/documents/${documentId}/attachments`);
      if (res.ok) {
        const data: AttachmentItem[] = await res.json();
        setAttachments(data);
      }
    } catch (err) {
      console.error('Failed to load attachments:', err);
    }
  };

  useEffect(() => {
    loadAttachments();
  }, [documentId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch(`${apiBase}/api/documents/${documentId}/attachments`, {
        method: 'POST',
        body: formData,
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || 'Upload failed');
      }

      setAttachments((prev) => [payload, ...prev]);
    } catch (err: any) {
      setError(err.message || 'Could not upload file');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDelete = async (attachmentId: string) => {
    try {
      const res = await fetch(`${apiBase}/api/attachments/${attachmentId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setAttachments((prev) => prev.filter((item) => item.id !== attachmentId));
      }
    } catch (err) {
      console.error('Failed to delete attachment:', err);
    }
  };

  return (
    <div className="w-full max-w-[816px] mx-auto mt-6 bg-white border border-slate-200 rounded-sm p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 text-slate-800 font-semibold text-sm">
          <Paperclip className="w-4 h-4 text-blue-600" />
          <span>Persistent Document Files ({attachments.length})</span>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileChange}
            className="hidden"
            id="doc-file-upload"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Uploading...' : 'Upload File'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-3 px-3 py-2 text-xs rounded bg-red-50 text-red-700 border border-red-200">
          {error}
        </div>
      )}

      {attachments.length === 0 ? (
        <p className="text-xs text-slate-400">
          No files attached yet. Uploaded files are persisted in PostgreSQL and survive restarts.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {attachments.map((file) => (
            <li key={file.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2.5 min-w-0">
                <File className="w-4 h-4 text-slate-400 shrink-0" />
                <div className="truncate">
                  <p className="font-medium text-slate-700 truncate">{file.original_name}</p>
                  <p className="text-xs text-slate-400">
                    {formatBytes(file.size_bytes)} · {file.mime_type}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`${apiBase}/api/attachments/${file.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded"
                  title="Open / Download"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => handleDelete(file.id)}
                  className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"
                  title="Delete file"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
