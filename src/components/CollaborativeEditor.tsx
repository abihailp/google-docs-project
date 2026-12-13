import React, { useEffect, useMemo, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Collaboration from '@tiptap/extension-collaboration';
import CollaborationCursor from '@tiptap/extension-collaboration-cursor';
import * as Y from 'yjs';
import { HocuspocusProvider } from '@hocuspocus/provider';
import { Toolbar } from './Toolbar';
import { AttachmentsPanel } from './AttachmentsPanel';
import { Users, Wifi, WifiOff } from 'lucide-react';

interface CollaborativeEditorProps {
  documentId: string;
  title: string;
  onTitleChange: (newTitle: string) => void;
}

const CURSOR_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2'];

export const CollaborativeEditor: React.FC<CollaborativeEditorProps> = ({
  documentId,
  title,
  onTitleChange,
}) => {
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [activeUsers, setActiveUsers] = useState<number>(1);
  const [localTitle, setLocalTitle] = useState(title);

  useEffect(() => {
    setLocalTitle(title);
  }, [title]);

  const userIdentity = useMemo(() => {
    const randomColor = CURSOR_COLORS[Math.floor(Math.random() * CURSOR_COLORS.length)];
    const randomNum = Math.floor(100 + Math.random() * 900);
    return {
      name: `Editor #${randomNum}`,
      color: randomColor,
    };
  }, []);

  const { ydoc, provider } = useMemo(() => {
    const doc = new Y.Doc();
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const baseUrl =
      import.meta.env.VITE_WS_URL || `${protocol}//${window.location.host}/collaboration`;

    const wsProvider = new HocuspocusProvider({
      url: baseUrl,
      name: documentId,
      document: doc,
      onStatus: ({ status: s }) => setStatus(s),
      onAwarenessChange: ({ states }) => setActiveUsers(Math.max(1, states.length)),
    });

    return { ydoc: doc, provider: wsProvider };
  }, [documentId]);

  useEffect(() => {
    return () => {
      provider.destroy();
      ydoc.destroy();
    };
  }, [provider, ydoc]);

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          // Disable default history because Yjs handles distributed undo/redo
          history: false,
        }),
        Placeholder.configure({
          placeholder: 'Start typing or collaborate in real time...',
        }),
        Collaboration.configure({
          document: ydoc,
        }),
        CollaborationCursor.configure({
          provider,
          user: userIdentity,
        }),
      ],
    },
    [ydoc, provider, userIdentity]
  );

  const handleTitleBlur = () => {
    if (localTitle.trim() && localTitle !== title) {
      onTitleChange(localTitle.trim());
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Top Document Header */}
      <header className="flex items-center justify-between bg-white border-b border-slate-200 px-6 py-3">
        <input
          type="text"
          value={localTitle}
          onChange={(e) => setLocalTitle(e.target.value)}
          onBlur={handleTitleBlur}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="text-lg font-semibold text-slate-800 bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none rounded px-2 py-1 w-80"
          placeholder="Untitled Document"
        />

        <div className="flex items-center gap-4 text-sm">
          <span className="flex items-center gap-1.5 text-slate-600 bg-slate-100 px-3 py-1 rounded-full">
            <Users className="w-4 h-4 text-blue-600" />
            {activeUsers} online
          </span>

          <span
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full font-medium ${
              status === 'connected'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {status === 'connected' ? (
              <>
                <Wifi className="w-4 h-4" /> Synced
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4" /> {status}
              </>
            )}
          </span>
        </div>
      </header>

      {/* Formatting Toolbar */}
      <Toolbar editor={editor} />

      {/* Google Docs-style Page Canvas + Persistent Attachments */}
      <main className="flex-1 overflow-y-auto py-8 px-4 flex flex-col items-center">
        <div className="w-full max-w-[816px] bg-white shadow-sm border border-slate-200 rounded-sm px-16 py-14">
          <EditorContent editor={editor} />
        </div>
        <AttachmentsPanel documentId={documentId} />
      </main>
    </div>
  );
};
