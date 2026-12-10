"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import  Navbar  from "@/components/Navbar";
import { apiFetch, getToken } from "@/lib/api";
import type { FileRecord, User } from "@/lib/types";
import { formatBytes } from "@/lib/utils";

type AdminTab = "deleted" | "all" | "users";

export default function AdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>("deleted");
  const [deleted, setDeleted] = useState<FileRecord[]>([]);
  const [active, setActive] = useState<FileRecord[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  async function loadAll() {
    setLoading(true);
    setError("");
    try {
      const [deletedData, activeData, usersData] = await Promise.all([
        apiFetch<{ files: FileRecord[] }>("/api/files?status=deleted"),
        apiFetch<{ files: FileRecord[] }>("/api/files?status=active"),
        apiFetch<{ users: User[] }>("/api/admin/users"),
      ]);
      setDeleted(deletedData.files);
      setActive(activeData.files);
      setUsers(usersData.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load admin data");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    const stored = localStorage.getItem("studyos_user");
    let user: User | null = null;
    if (stored) {
      try { user = JSON.parse(stored); } catch {}
    }
    if (!user) {
      apiFetch<{ user: User }>("/auth/me")
        .then((data) => {
          localStorage.setItem("studyos_user", JSON.stringify(data.user));
          if (data.user.role !== "admin") router.replace("/");
          else void loadAll();
        })
        .catch((err) => setError(err.message));
      return;
    }
    if (user.role !== "admin") {
      router.replace("/");
      return;
    }
    queueMicrotask(() => void loadAll());
  }, [router]);

  async function action(path: "/api/admin/restore" | "/api/admin/delete" | "/api/admin/verify" | "/api/admin/disable-user", body: object) {
    setBusyId(JSON.stringify(body));
    setError("");
    try {
      await apiFetch(path, { method: "POST", body: JSON.stringify(body) });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <h1 className="mb-6 text-2xl font-bold">Admin Panel</h1>
        <div className="mb-5 grid grid-cols-3 rounded-xl border border-slate-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-950">
          {([
            ["deleted", "Deleted Files"],
            ["all", "All Files"],
            ["users", "Users"],
          ] as [AdminTab, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-lg px-2 py-2 text-xs font-medium sm:text-sm ${tab === key ? "bg-slate-100 dark:bg-zinc-800" : "text-slate-500"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          {loading ? (
            <p className="px-4 py-12 text-center text-sm text-slate-500">Loading admin data...</p>
          ) : tab === "deleted" ? (
            deleted.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-slate-500">No deleted files</p>
            ) : (
              deleted.map((file) => (
                <div key={file.id} className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 last:border-0 dark:border-zinc-800">
                  <div className="min-w-0">
                    <p className="break-all font-medium">{file.fileName}</p>
                    <p className="text-sm text-slate-500">{file.exam} · {file.subject} · {formatBytes(file.size)}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === JSON.stringify({ fileId: file.id })}
                    onClick={() => void action("/api/admin/restore", { fileId: file.id })}
                    className="h-9 shrink-0 rounded-lg border border-indigo-200 px-3 text-sm font-medium text-indigo-600 disabled:opacity-60"
                  >
                    Restore
                  </button>
                </div>
              ))
            )
          ) : tab === "all" ? (
            active.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-slate-500">No active files</p>
            ) : (
              active.map((file) => (
                <div key={file.id} className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 last:border-0 dark:border-zinc-800">
                  <div className="min-w-0">
                    <p className="break-all font-medium">{file.fileName}</p>
                    <p className="text-sm text-slate-500">{file.exam} · {file.subject} · {file.verified ? "Verified" : "Unverified"}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      disabled={busyId === JSON.stringify({ fileId: file.id })}
                      onClick={() => void action("/api/admin/verify", { fileId: file.id })}
                      className={`h-9 rounded-lg border px-3 text-sm font-medium disabled:opacity-60 ${file.verified ? "border-emerald-200 text-emerald-600" : "border-slate-200"}`}
                    >
                      {file.verified ? "Verified" : "Verify"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === JSON.stringify({ fileId: file.id })}
                      onClick={() => void action("/api/admin/delete", { fileId: file.id })}
                      className="h-9 rounded-lg border border-red-200 px-3 text-sm font-medium text-red-600 disabled:opacity-60"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )
          ) : (
            users.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-slate-500">No users found</p>
            ) : (
              users.map((user) => (
                <div key={user.id} className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 last:border-0 dark:border-zinc-800">
                  <div className="min-w-0">
                    <p className="font-medium">{user.name}</p>
                    <p className="break-all text-sm text-slate-500">{user.email} · {user.role}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === JSON.stringify({ userId: user.id })}
                    onClick={() => void action("/api/admin/disable-user", { userId: user.id })}
                    className="h-9 shrink-0 rounded-lg border border-red-200 px-3 text-sm font-medium text-red-600 disabled:opacity-60"
                  >
                    Disable
                  </button>
                </div>
              ))
            )
          )}
        </div>
      </main>
    </div>
  );
}
