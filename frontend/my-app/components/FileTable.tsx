"use client";

import { Download, Trash2 } from "lucide-react";
import { BadgeCheck } from "lucide-react";
import type { FileRecord } from "@/lib/types";
import { formatBytes } from "@/lib/utils";

export function FileTable({
  files,
  type,
  isAdmin,
  onDelete,
  deletingId,
}: {
  files: FileRecord[];
  type: "json" | "pdf";
  isAdmin: boolean;
  onDelete?: (id: string) => void;
  deletingId?: string;
}) {
  return (
    <div className="overflow-x-hidden">
      {files.length === 0 ? (
        <div className="px-4 py-12 text-center text-sm text-slate-500 dark:text-zinc-400">
          No files found
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-zinc-800">
          {files.map((file) => (
            <div key={file.id} className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="max-w-full break-all font-medium">{file.fileName}</p>
                  {file.verified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                      <BadgeCheck className="h-3 w-3" /> Verified
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
                  {file.subject} · {file.uploader} · {formatBytes(file.size)}
                </p>
                {type === "json" && file.questionCount !== undefined && (
                  <p className="mt-1 text-xs text-slate-400">{file.questionCount} questions</p>
                )}
                <p className="mt-1 text-xs text-slate-400">{new Date(file.uploadedAt).toLocaleDateString()}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={file.downloadUrl}
                  download
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                >
                  <Download className="h-4 w-4" /> Download
                </a>
                {isAdmin && onDelete && (
                  <button
                    type="button"
                    disabled={deletingId === file.id}
                    onClick={() => onDelete(file.id)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-60 dark:border-red-900 dark:hover:bg-red-950"
                  >
                    <Trash2 className="h-4 w-4" />
                    {deletingId === file.id ? "Deleting..." : "Delete"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
