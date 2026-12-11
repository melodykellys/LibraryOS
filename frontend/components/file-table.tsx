"use client";

import { useState } from "react";
import { ApiError, downloadFile, updateFile } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { FileRecord } from "@/lib/types";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FileTable({
  files,
  onChanged,
  deletedMode = false,
}: {
  files: FileRecord[];
  onChanged: () => void;
  deletedMode?: boolean;
}) {
  const { token, user } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function handleDownload(file: FileRecord) {
    if (!token) return;
    setBusy(file.id);
    setError("");
    try {
      await downloadFile(token, file);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Download failed.");
    } finally {
      setBusy(null);
    }
  }

  async function handleAction(file: FileRecord, action: "delete" | "restore" | "verify") {
    if (!token) return;
    setBusy(file.id);
    setError("");
    try {
      await updateFile(token, action, file.id);
      onChanged();
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 403
          ? "Only admin can do this."
          : cause instanceof Error
            ? cause.message
            : "Could not update file.",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="table-wrap">
      {error && <p className="inline-notice notice-error">{error}</p>}
      {files.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon">▤</span>
          <h3>No files here yet</h3>
          <p>Files you add will appear in this list.</p>
        </div>
      ) : (
        <table className="file-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th>File name</th>
              <th>Added by</th>
              <th>Size</th>
              {!deletedMode && files.some((file) => file.type === "json") && <th>Questions</th>}
              <th>Review</th>
              <th>Uploaded</th>
              <th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {files.map((file) => (
              <tr key={file.id}>
                <td data-label="Subject"><strong>{file.subject}</strong></td>
                <td data-label="File name">
                  <span className="file-name-cell">
                    <span className={`file-type-icon type-${file.type}`}>{file.type === "json" ? "{ }" : "PDF"}</span>
                    <span className="truncate-name" title={file.fileName}>{file.fileName}</span>
                  </span>
                </td>
                <td data-label="Added by">{file.uploader}</td>
                <td data-label="Size">{formatSize(file.sizeBytes)}</td>
                {!deletedMode && files.some((entry) => entry.type === "json") && (
                  <td data-label="Questions">{file.questionCount ?? "—"}</td>
                )}
                <td data-label="Review">
                  {file.verified ? <span className="verified-badge">✓ Verified</span> : <span className="pending-badge">Pending</span>}
                </td>
                <td data-label="Uploaded">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(file.uploadedAt))}</td>
                <td data-label="Actions">
                  <div className="row-actions">
                    {!deletedMode && (
                      <button className="button button-quiet button-small" disabled={busy === file.id} onClick={() => void handleDownload(file)}>
                        {busy === file.id ? "Working…" : "Download"}
                      </button>
                    )}
                    {user?.role === "admin" && deletedMode && (
                      <button className="button button-secondary button-small" disabled={busy === file.id} onClick={() => void handleAction(file, "restore")}>Restore</button>
                    )}
                    {user?.role === "admin" && !deletedMode && !file.verified && (
                      <button className="button button-quiet button-small" disabled={busy === file.id} onClick={() => void handleAction(file, "verify")}>Verify</button>
                    )}
                    {user?.role === "admin" && !deletedMode && (
                      <button className="button button-danger button-small" disabled={busy === file.id} onClick={() => void handleAction(file, "delete")}>Delete</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
