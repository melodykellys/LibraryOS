"use client";

import { useCallback, useEffect, useState } from "react";
import { ProtectedPage } from "@/components/protected-page";
import { FileTable } from "@/components/file-table";
import { ApiError, disableUser, getAdminUsers, getFiles, type AdminUser } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { FileRecord } from "@/lib/types";

type AdminTab = "deleted" | "files" | "users";

export default function AdminPage() {
  const { token } = useAuth();
  const [tab, setTab] = useState<AdminTab>("deleted");
  const [deletedFiles, setDeletedFiles] = useState<FileRecord[]>([]);
  const [activeFiles, setActiveFiles] = useState<FileRecord[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const [deleted, active, registeredUsers] = await Promise.all([
        getFiles(token, { status: "deleted" }),
        getFiles(token, { status: "active" }),
        getAdminUsers(token),
      ]);
      setDeletedFiles(deleted);
      setActiveFiles(active);
      setUsers(registeredUsers);
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 403 ? "Only admin can do this." : cause instanceof Error ? cause.message : "Could not load admin data.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleDisable(user: AdminUser) {
    if (!token) return;
    setBusyUser(user.id);
    setError("");
    setMessage("");
    try {
      await disableUser(token, user.id);
      setMessage(`${user.displayName}'s account has been disabled.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 403 ? "Only admin can do this." : cause instanceof Error ? cause.message : "Could not disable this account.");
    } finally {
      setBusyUser(null);
    }
  }

  return (
    <ProtectedPage adminOnly>
      <main className="page-container">
        <section className="collection-heading admin-heading">
          <div>
            <p className="eyebrow">LIBRARY SETTINGS</p>
            <h1>Admin panel<span className="heading-period">.</span></h1>
            <p className="welcome-copy">Review shared files and manage member access.</p>
          </div>
          <span className="admin-shield">✓ Admin access</span>
        </section>
        <div className="admin-tabs" role="tablist" aria-label="Admin sections">
          <button className={tab === "deleted" ? "admin-tab active" : "admin-tab"} onClick={() => setTab("deleted")} role="tab" aria-selected={tab === "deleted"}>Deleted files <span>{deletedFiles.length}</span></button>
          <button className={tab === "files" ? "admin-tab active" : "admin-tab"} onClick={() => setTab("files")} role="tab" aria-selected={tab === "files"}>All active files <span>{activeFiles.length}</span></button>
          <button className={tab === "users" ? "admin-tab active" : "admin-tab"} onClick={() => setTab("users")} role="tab" aria-selected={tab === "users"}>Members <span>{users.length}</span></button>
        </div>
        {error && <p className="inline-notice notice-error">{error}</p>}
        {message && <p className="inline-notice notice-success">{message}</p>}
        <section className="panel admin-panel">
          {loading ? <div className="loading-row"><div className="loading-mark" /> Loading admin data…</div> : (
            tab === "deleted" ? (
              <>
                <div className="panel-heading"><div><p className="eyebrow">RECOVERABLE</p><h2>Deleted files</h2></div></div>
                <FileTable files={deletedFiles} deletedMode onChanged={() => void refresh()} />
              </>
            ) : tab === "files" ? (
              <>
                <div className="panel-heading"><div><p className="eyebrow">LIBRARY CONTENT</p><h2>All active files</h2></div></div>
                <FileTable files={activeFiles} onChanged={() => void refresh()} />
              </>
            ) : (
              <>
                <div className="panel-heading"><div><p className="eyebrow">ACCOUNT ACCESS</p><h2>Library members</h2></div></div>
                {users.length === 0 ? <div className="empty-state"><h3>No member accounts yet.</h3></div> : (
                  <div className="member-list">
                    {users.map((user) => (
                      <article className="member-row" key={user.id}>
                        <span className="user-avatar">{user.displayName.slice(0, 1).toUpperCase()}</span>
                        <div className="member-meta">
                          <strong>{user.displayName}</strong>
                          <span>{user.email}</span>
                        </div>
                        <span className={`role-pill ${user.role === "admin" ? "role-admin" : ""}`}>{user.role}</span>
                        {user.isDisabled ? <span className="disabled-label">Disabled</span> : user.role !== "admin" && (
                          <button className="button button-danger button-small" disabled={busyUser === user.id} onClick={() => void handleDisable(user)}>
                            {busyUser === user.id ? "Disabling…" : "Disable"}
                          </button>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </>
            )
          )}
        </section>
        <footer className="page-footer">Admin changes are recorded in the activity feed.</footer>
      </main>
    </ProtectedPage>
  );
}
