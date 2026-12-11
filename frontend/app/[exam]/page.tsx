"use client";
                                                           
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FileTable } from "@/components/file-table";
import { ProtectedPage } from "@/components/protected-page";
import { UploadDialog } from "@/components/upload-dialog";
import { getFiles } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { Exam, FileRecord } from "@/lib/types";

const exams: Exam[] = ["NECO", "WAEC", "JAMB", "BECE"];

export default function ExamPage() {
  const params = useParams<{ exam: string }>();
  const exam = exams.find((item) => item === params.exam.toUpperCase());
  const { token } = useAuth();
  const [tab, setTab] = useState<"json" | "pdf">("json");
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadMessage, setUploadMessage] = useState("");

  const refresh = useCallback(() => {
    if (!token || !exam) return;
    setLoading(true);
    setError("");
    getFiles(token, { exam, type: tab, status: "active" })
      .then(setFiles)
      .catch((cause: Error) => setError(cause.message))
      .finally(() => setLoading(false));
  }, [exam, tab, token]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const title = useMemo(() => (tab === "json" ? "Production" : "Sandbox"), [tab]);

  if (!exam) {
    return (
      <ProtectedPage>
        <main className="page-container">
          <div className="empty-state">
            <h1>Exam collection not found</h1>
            <Link href="/" className="button button-primary">Back to library</Link>
          </div>
        </main>
      </ProtectedPage>
    );
  }

  return (
    <ProtectedPage>
      <main className="page-container">
        <div className="breadcrumb"><Link href="/">Library</Link><span>/</span><strong>{exam}</strong></div>
        <section className="collection-heading">
          <div>
            <p className="eyebrow">EXAM COLLECTION</p>
            <h1>{exam} <span className="heading-period">.</span></h1>
            <p className="welcome-copy">Browse shared resources or add something useful for the community.</p>
          </div>
          <button className="button button-primary" onClick={() => setUploadOpen(true)}>
            <span aria-hidden="true">＋</span> Upload file
          </button>
        </section>
        <div className="collection-tabs" role="tablist" aria-label="File category">
          <button className={tab === "json" ? "collection-tab selected" : "collection-tab"} onClick={() => setTab("json")} role="tab" aria-selected={tab === "json"}>
            <span className="tab-icon tab-icon-json">{ }</span>
            <span><strong>Production</strong><small>Question banks used in StudyOS</small></span>
          </button>
          <button className={tab === "pdf" ? "collection-tab selected" : "collection-tab"} onClick={() => setTab("pdf")} role="tab" aria-selected={tab === "pdf"}>
            <span className="tab-icon tab-icon-pdf">PDF</span>
            <span><strong>Sandbox <i className="sandbox-label">NOT FOR PRODUCTION</i></strong><small>Syllabus files for AI exam creation</small></span>
          </button>
        </div>
        <section className="panel collection-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">{exam} · {title.toUpperCase()}</p>
              <h2>{tab === "json" ? "Question banks" : "Syllabus files"}</h2>
            </div>
            <span className="result-count">{files.length} {files.length === 1 ? "file" : "files"}</span>
          </div>
          {tab === "pdf" && <p className="sandbox-warning">Sandbox resources are for syllabus and AI exam creation only. They are not used in production question banks.</p>}
          {error && <p className="inline-notice notice-error">{error}</p>}
          {uploadMessage && <p className="inline-notice notice-success" role="status">{uploadMessage}</p>}
          {loading ? <div className="loading-row"><div className="loading-mark" /> Loading files…</div> : (
            <FileTable files={files} onChanged={refresh} />
          )}
        </section>
        <footer className="page-footer"><Link href="/">← Back to all exams</Link></footer>
      </main>
      {uploadOpen && (
        <UploadDialog
          exam={exam}
          onClose={() => setUploadOpen(false)}
          onUploaded={(file) => {
            setUploadMessage(`${file.fileName} uploaded successfully.`);
            refresh();
          }}
        />
      )}
    </ProtectedPage>
  );
}
