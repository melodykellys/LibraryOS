"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import  Navbar  from "@/components/Navbar";
import { UploadDialog } from "@/components/UploadDialog";
import { FileTable } from "@/components/FileTable";
import { apiFetch } from "@/lib/api";
import type { Exam, FileRecord, User } from "@/lib/types";

const validExams: Exam[] = ["NECO", "WAEC", "JAMB", "BECE"];

function ExamContent() {
  const params = useParams();
  const router = useRouter();
  const examParam = String(params.exam || "").toUpperCase();
  const exam = validExams.includes(examParam as Exam) ? examParam as Exam : null;
  const [tab, setTab] = useState<"json" | "pdf">("json");
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [user] = useState<User | null>(() => {
    if (typeof window === "undefined") return null;
    const stored = localStorage.getItem("studyos_user");
    if (!stored) return null;
    try { return JSON.parse(stored) as User; } catch { return null; }
  });
  const [deletingId, setDeletingId] = useState("");

  const load = useCallback(async (type: "json" | "pdf" = tab) => {
    if (!exam) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{ files: FileRecord[] }>(
        `/api/files?exam=${exam}&type=${type}&status=active`,
      );
      setFiles(data.files);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load files");
    } finally {
      setLoading(false);
    }
  }, [exam, tab]);

  useEffect(() => {
    if (!exam) {
      router.replace("/");
      return;
    }
    queueMicrotask(() => void load(tab));
  }, [exam, load, router, tab]);

  async function changeTab(type: "json" | "pdf") {
    setTab(type);
    await load(type);
  }

  async function deleteFile(fileId: string) {
    setDeletingId(fileId);
    try {
      await apiFetch("/api/admin/delete", {
        method: "POST",
        body: JSON.stringify({ fileId }),
      });
      setFiles((current) => current.filter((file) => file.id !== fileId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete file");
    } finally {
      setDeletingId("");
    }
  }

  if (!exam) return null;

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">Exam section</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{exam}</h1>
          </div>
          {user ? (
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="h-10 shrink-0 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Upload File
            </button>
          ) : (
            <button
              type="button"
              onClick={() => router.push("/login")}
              className="h-10 shrink-0 rounded-lg border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
            >
              Login to upload
            </button>
          )}
        </div>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          <div className="grid grid-cols-2 border-b border-slate-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => void changeTab("json")}
              className={`border-b-2 px-4 py-4 text-left ${tab === "json" ? "border-indigo-600" : "border-transparent"}`}
            >
              <span className="block text-sm font-semibold">Production</span>
              <span className="mt-1 block text-xs text-slate-500 dark:text-zinc-400">Final question banks used by StudyOS app</span>
            </button>
            <button
              type="button"
              onClick={() => void changeTab("pdf")}
              className={`border-b-2 px-4 py-4 text-left ${tab === "pdf" ? "border-amber-500" : "border-transparent"}`}
            >
              <span className="block text-sm font-semibold">Sandbox</span>
              <span className="mt-1 block text-xs font-medium text-amber-600">Not for production — Syllabus files for AI exam creation</span>
            </button>
          </div>
          {error && <p className="border-b border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">{error}</p>}
          {loading ? (
            <div className="px-4 py-12 text-center text-sm text-slate-500">Loading files...</div>
          ) : (
            <FileTable
              files={files}
              type={tab}
              isAdmin={user?.role === "admin"}
              onDelete={deleteFile}
              deletingId={deletingId}
            />
          )}
        </div>
      </main>
      <UploadDialog
        exam={exam}
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onSuccess={() => void load(tab)}
      />
    </div>
  );
}

export default function ExamPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading...</div>}>
      <ExamContent />
    </Suspense>
  );
}
