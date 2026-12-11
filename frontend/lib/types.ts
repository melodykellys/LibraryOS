export type Exam = "NECO" | "WAEC" | "JAMB" | "BECE";
export type FileType = "json" | "pdf";
export type Role = "user" | "admin";

export interface User {
  id: string;
  displayName: string;
  email: string;
  role: Role;
  isDisabled?: boolean;
}

export interface FileRecord {
  id: string;
  exam: Exam;
  type: FileType;
  subject: string;
  fileName: string;
  uploader: string;
  uploaderId: string;
  uploadedAt: string;
  sizeBytes: number;
  questionCount: number | null;
  status: "active" | "deleted";
  verified: boolean;
}

export type ActivityAction =
  | "added"
  | "deleted"
  | "restored"
  | "verified"
  | "user_disabled";

export interface ActivityItem {
  id: string;
  actorName: string | null;
  action: ActivityAction;
  fileId: string | null;
  targetUserId: string | null;
  targetUserName: string | null;
  exam: Exam | null;
  subject: string | null;
  questionCount: number | null;
  createdAt: string;
}

export interface ExamCounts {
  counts: Record<Exam, number>;
  byType: Record<Exam, { json: number; pdf: number }>;
}

export interface ApiErrorPayload {
  ok?: false;
  error?: string;
  invalidQuestions?: number[];
  duplicates?: string[];
}
