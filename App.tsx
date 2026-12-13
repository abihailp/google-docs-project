import React, { useEffect, useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import { DocSummary } from './types/document';
import { CollaborativeEditor } from './components/CollaborativeEditor';

export default function App() {
  const [documents, setDocuments] = useState<DocSummary[]>([]);
  const [activeDoc, setActiveDoc] = useState<DocSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const apiBase = import.meta.env.VITE_API_URL || '';

  const fetchDocuments = async () => {
    try {
      const res = await fetch(`${apiBase}/api/documents`);
      const data: DocSummary[] = await res.json();
      setDocuments(data);
      if (data.length > 0 && !activeDoc) {
        setActiveDoc(data[0]);
      }
    } catch (err) {
      console.error('Failed to fetch documents:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  const handleCreateDoc = async () => {
    try {
      const res = await fetch(`${apiBase}/api/documents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Untitled Document' }),
      });
      const newDoc: DocSummary = await res.json();
      setDocuments((prev) => [newDoc, ...prev]);
      setActiveDoc(newDoc);
    } catch (err) {
      console.error('Failed to create document:', err);
    }
  };

  const handleRenameDoc = async (newTitle: string) => {
    if (!activeDoc) return;
    try {
      const res = await fetch(`${apiBase}/api/documents/${activeDoc.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: newTitle }),
      });
      const updated = await res.json();
      setActiveDoc((prev) => (prev ? { ...prev, title: updated.title } : null));
      setDocuments((prev) =>
        prev.map((d) => (d.id === activeDoc.id ? { ...d, title: updated.title } : d))
      );
    } catch (err) {
      console.error('Failed to rename document:', err);
    }
  };

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Left Document Sidebar */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-blue-600 text-lg">
            <FileText className="w-6 h-6" />
            <span>CollabDocs</span>
          </div>
          <button
            onClick={handleCreateDoc}
            className="p-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition"
            title="New Document"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loading ? (
            <p className="text-sm text-slate-400 px-3 py-2">Loading docs...</p>
          ) : documents.length === 0 ? (
            <p className="text-sm text-slate-400 px-3 py-2">No documents yet. Click + to create.</p>
          ) : (
            documents.map((doc) => (
              <button
                key={doc.id}
                onClick={() => setActiveDoc(doc)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition truncate ${
                  activeDoc?.id === doc.id
                    ? 'bg-blue-50 text-blue-700 font-medium'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {doc.title}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Main Editor Workspace */}
      <div className="flex-1 flex flex-col bg-slate-100 overflow-hidden">
        {activeDoc ? (
          <CollaborativeEditor
            key={activeDoc.id}
            documentId={activeDoc.id}
            title={activeDoc.title}
            onTitleChange={handleRenameDoc}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-500">
            <FileText className="w-12 h-12 mb-3 text-slate-300" />
            <p className="mb-4">Select a document or create a new one to start editing.</p>
            <button
              onClick={handleCreateDoc}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium"
            >
              Create First Document
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
