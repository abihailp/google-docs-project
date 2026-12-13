export interface DocSummary {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface AttachmentItem {
  id: string;
  document_id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}
