"use client";

import { useId, useRef, useState, type DragEvent, type FormEvent } from "react";
import { apiRequest, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { Exam, FileRecord } from "@/lib/types";

const MAX_JSON_BYTES = 10 * 1024 * 1024;
const MAX_PDF_BYTES = 20 * 1024 * 1024;
const requiredAnswers = new Set(["A", "B", "C", "D"]);

function suggestSubjectFromFileName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

interface ValidationResult {
  questionCount: number;
  invalidQuestions: number[];
  duplicates: string[];
  error?: string;
}

function inspectQuestionJson(text: string): ValidationResult {
  const parsed: unknown = JSON.parse(text);
  if (!Array.isArray(parsed)) {
    return { questionCount: 0, invalidQuestions: [], duplicates: [], error: "JSON must be a root-level question array." };
  }

  const invalidQuestions: number[] = [];
  const duplicates = new Set<string>();
  const ids = new Set<string>();
  parsed.forEach((value: unknown, index: number) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      invalidQuestions.push(index + 1);
      return;
    }
    const item = value as Record<string, unknown>;
    const idIsValid =
      (typeof item.id === "string" && item.id.trim().length > 0) ||
      (typeof item.id === "number" && Number.isFinite(item.id));
    const normalizedId = idIsValid ? String(item.id) : "";
    if (
      typeof item.question !== "string" ||
      !item.question.trim() ||
      !Array.isArray(item.options) ||
      item.options.length !== 4 ||
      !item.options.every((option) => typeof option === "string" && option.trim()) ||
      typeof item.answer !== "string" ||
      !requiredAnswers.has(item.answer) ||
      typeof item.topic !== "string" ||
      !item.topic.trim() ||
      typeof item.difficulty !== "string" ||
      !item.difficulty.trim() ||
      !idIsValid
    ) {
      invalidQuestions.push(index + 1);
    }
    if (idIsValid) {
      if (ids.has(normalizedId)) duplicates.add(normalizedId);
      ids.add(normalizedId);
    }
  });
  return {
    questionCount: parsed.length,
    invalidQuestions,
    duplicates: [...duplicates],
  };
}

export function UploadDialog({
  exam,
  onClose,
  onUploaded,
}: {
  exam: Exam;
  onClose: () => void;
  onUploaded: (file: FileRecord) => void;
}) {
  const { token } = useAuth();
  const fileInputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [subject, setSubject] = useState("");
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  async function chooseFile(next: File | undefined) {
    setError("");
    setValidation(null);
    if (!next) return;
    const lowerName = next.name.toLowerCase();
    const isJson = lowerName.endsWith(".json");
    const isPdf = lowerName.endsWith(".pdf");
    if (!isJson && !isPdf) {
      setError("Only .json or .pdf files are allowed.");
      return;
    }
    const maxBytes = isJson ? MAX_JSON_BYTES : MAX_PDF_BYTES;
    if (next.size > maxBytes) {
      setError(`File too large. ${isJson ? "JSON" : "PDF"} files must be no larger than ${isJson ? "10" : "20"} MB.`);
      return;
    }
    if (isJson && next.type && !["application/json", "text/json"].includes(next.type)) {
      setError("This file is not identified as JSON.");
      return;
    }
    if (isPdf && next.type && next.type !== "application/pdf") {
      setError("This file is not identified as a PDF.");
      return;
    }

    setFile(next);
    setSubject((currentSubject) => currentSubject || suggestSubjectFromFileName(next.name));
    if (isJson) {
      try {
        setValidation(inspectQuestionJson(await next.text()));
      } catch {
        setError("Could not parse this file as valid UTF-8 JSON.");
      }
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    void chooseFile(event.dataTransfer.files[0]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!file || !token) {
      setError("Choose a file before uploading.");
      return;
    }
    if (!subject.trim()) {
      setError("Enter a subject for this file.");
      return;
    }
    if (file.name.toLowerCase().endsWith(".json")) {
      if (!validation || validation.error) {
        setError(validation?.error ?? "The JSON file could not be validated.");
        return;
      }
      if (validation.questionCount < 700) {
        setError(`This file has only ${validation.questionCount} questions. Minimum is 700.`);
        return;
      }
      if (validation.invalidQuestions.length || validation.duplicates.length) {
        setError("Fix the invalid questions and duplicate IDs before uploading.");
        return;
      }
    }

    const body = new FormData();
    body.append("file", file);
    body.append("exam", exam);
    body.append("subject", subject.trim());
    setBusy(true);
    try {
      const response = await apiRequest<{ file: FileRecord }>("/api/files/upload", {
        method: "POST",
        token,
        body,
      });
      onUploaded(response.file);
      onClose();
    } catch (cause) {
      if (cause instanceof ApiError) {
        const detail = cause.details;
        const invalid =
          detail?.invalidQuestions?.length
            ? ` Invalid questions: ${detail.invalidQuestions.map((number) => `#${number}`).join(", ")}.`
            : "";
        const duplicates =
          detail?.duplicates?.length
            ? ` Duplicate IDs: ${detail.duplicates.join(", ")}.`
            : "";
        setError(`${cause.message}${invalid}${duplicates}`);
      } else {
        setError(cause instanceof Error ? cause.message : "Upload failed.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) onClose();
    }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="upload-title">
        <div className="modal-heading">
          <div>
            <p className="eyebrow">ADD TO {exam}</p>
            <h2 id="upload-title">Upload a file</h2>
          </div>
          <button type="button" className="icon-button" aria-label="Close upload dialog" onClick={onClose}>×</button>
        </div>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="upload-subject">Subject</label>
          <input
            className="text-input"
            id="upload-subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder="e.g. Mathematics"
            maxLength={120}
            required
          />
          <small className="subject-suggestion-hint">Suggested from the filename. You can edit it before uploading.</small>
          <label
            className={`drop-zone ${dragging ? "drop-zone-active" : ""}`}
            htmlFor={fileInputId}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <input
              ref={inputRef}
              id={fileInputId}
              className="sr-only"
              type="file"
              accept=".json,.pdf,application/json,application/pdf"
              onChange={(event) => void chooseFile(event.target.files?.[0])}
            />
            <span className="upload-glyph">↑</span>
            <strong>{file ? file.name : "Drop your file here"}</strong>
            <span>{file ? `${(file.size / (1024 * 1024)).toFixed(2)} MB` : "or click to browse · JSON up to 10 MB · PDF up to 20 MB"}</span>
          </label>
          {validation && (
            <div className={`validation-box ${validation.invalidQuestions.length || validation.duplicates.length || validation.questionCount < 700 ? "validation-invalid" : "validation-valid"}`}>
              <strong>Detected: {validation.questionCount} questions</strong>
              {validation.questionCount < 700 && <p>Minimum is 700 questions.</p>}
              {!!validation.invalidQuestions.length && (
                <p>Invalid questions: {validation.invalidQuestions.map((number) => `#${number}`).join(", ")}</p>
              )}
              {!!validation.duplicates.length && <p>Duplicate IDs: {validation.duplicates.join(", ")}</p>}
            </div>
          )}
          {error && <p className="inline-notice notice-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-quiet" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={busy || !file}>
              {busy ? "Uploading…" : "Upload file"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
