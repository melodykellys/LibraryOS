"use client";

import { FormEvent, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import type { Exam, FileRecord } from "@/lib/types";

type JsonCheck = {
  count: number;
  invalid: { number: number; missing: string[] }[];
  duplicates: string[];
};

export function UploadDialog({
  exam,
  open,
  onOpenChange,
  onSuccess,
}: {
  exam: Exam;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [subject, setSubject] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<JsonCheck | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function inspectFile(selected: File) {
    setFile(selected);
    setCheck(null);
    setError("");
    const name = selected.name.toLowerCase();
    const type = name.endsWith(".json") ? "json" : name.endsWith(".pdf") ? "pdf" : null;
    if (!type) {
      setError("Only .json or .pdf allowed");
      return;
    }
    if (type === "json" && selected.size > 10 * 1024 * 1024) {
      setError("File too large");
      return;
    }
    if (type === "pdf" && selected.size > 20 * 1024 * 1024) {
      setError("File too large");
      return;
    }
    if (type === "json") {
      try {
        const text = await selected.text();
        const parsed = JSON.parse(text);
        const questions = Array.isArray(parsed) ? parsed : parsed.questions;
        if (!Array.isArray(questions)) throw new Error("Invalid JSON structure");

        const required = ["id", "question", "options", "correctAnswer", "subject"];
        const invalid: JsonCheck["invalid"] = [];
        const ids = new Set<string>();
        const duplicates = new Set<string>();
        questions.forEach((item: Record<string, unknown>, index: number) => {
          if (!item || typeof item !== "object") {
            invalid.push({ number: index + 1, missing: required });
            return;
          }
          const missing = required.filter((field) => {
            const value = item[field];
            return value === undefined || value === null || value === "";
          });
          if (missing.length) invalid.push({ number: index + 1, missing });
          if (typeof item.id === "string") {
            if (ids.has(item.id)) duplicates.add(item.id);
            ids.add(item.id);
          }
        });
        setCheck({ count: questions.length, invalid, duplicates: [...duplicates] });
        if (questions.length < 700) setError(`This file has only ${questions.length} questions. Minimum is 700.`);
      } catch (err) {
        setError(err instanceof SyntaxError ? "Invalid JSON file" : err instanceof Error ? err.message : "Invalid JSON file");
      }
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!file || !subject.trim()) {
      setError(!subject.trim() ? "Subject is required" : "Choose a file");
      return;
    }
    if (file.name.toLowerCase().endsWith(".json") && check) {
      if (check.count < 700) {
        setError(`This file has only ${check.count} questions. Minimum is 700.`);
        return;
      }
      if (check.invalid.length || check.duplicates.length) {
        setError("Fix the JSON validation errors before uploading");
        return;
      }
    }
    setLoading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("exam", exam);
      form.append("subject", subject.trim());
      await apiFetch<{ ok: true; file: FileRecord }>("/api/files/upload", {
        method: "POST",
        body: form,
      });
      toast.success("File uploaded successfully");
      onOpenChange(false);
      setFile(null);
      setSubject("");
      setCheck(null);
      onSuccess();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to upload file";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl dark:bg-zinc-950 sm:max-w-lg sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Upload file</h2>
            <p className="text-sm text-slate-500 dark:text-zinc-400">{exam}</p>
          </div>
          <button type="button" aria-label="Close" onClick={() => onOpenChange(false)} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-zinc-900">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="block text-sm font-medium">
            Subject
            <input
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              placeholder="e.g. Biology"
              className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-transparent px-3 outline-none focus:border-indigo-500 dark:border-zinc-800"
            />
          </label>
          <div
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const dropped = event.dataTransfer.files[0];
              if (dropped) void inspectFile(dropped);
            }}
            onClick={() => inputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center hover:border-indigo-400 dark:border-zinc-700"
          >
            <Upload className="mb-2 h-6 w-6 text-indigo-500" />
            <p className="text-sm font-medium">{file ? file.name : "Choose or drag a file"}</p>
            <p className="mt-1 text-xs text-slate-400">JSON up to 10 MB · PDF up to 20 MB</p>
            <input
              ref={inputRef}
              type="file"
              accept=".json,.pdf"
              className="hidden"
              onChange={(event) => {
                const selected = event.target.files?.[0];
                if (selected) void inspectFile(selected);
              }}
            />
          </div>
          {check && (
            <div className="rounded-lg bg-slate-50 px-3 py-3 text-sm dark:bg-zinc-900">
              <p className="font-medium">Detected: {check.count} questions</p>
              {check.count < 700 && <p className="mt-1 text-red-600 dark:text-red-400">This file has only {check.count} questions. Minimum is 700.</p>}
              {check.invalid.map((item) => (
                <p key={item.number} className="mt-1 text-red-600 dark:text-red-400">
                  Invalid questions: #{item.number} — missing {item.missing.join(", ")}
                </p>
              ))}
              {check.duplicates.length > 0 && (
                <p className="mt-1 text-red-600 dark:text-red-400">Duplicate IDs found: {check.duplicates.join(", ")}</p>
              )}
            </div>
          )}
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Uploading..." : "Upload file"}
          </button>
        </form>
      </div>
    </div>
  );
}
