export type Exam = 'NECO' | 'WAEC' | 'JAMB' | 'BECE';
export type FileType = 'json' | 'pdf';

export type FileRecord = {
  id: string;
  exam: Exam;
  type: FileType;
  subject: string;
  fileName: string;
  uploader: string;
  uploadedAt: string; // ISO date string
  size: number; // in bytes
  questionCount?: number; // JSON files only
  status: 'active' | 'deleted';
  verified: boolean;
  downloadUrl: string;
};

export type ActivityItem = {
  id: string;
  actorName: string;
  action: 'added' | 'deleted' | 'restored' | 'verified';
  exam: Exam;
  subject: string;
  questionCount?: number;
  createdAt: string; // ISO date string
};

export type User = {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  avatarUrl?: string;
};
