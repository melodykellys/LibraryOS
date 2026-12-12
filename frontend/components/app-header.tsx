"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { StudyOSLogo } from "./studyos-logo";

export function AppHeader() {
  const { user, logout } = useAuth();
  const router = useRouter();

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  return (
    <header className="topbar">
      <Link href="/" className="brand" aria-label="StudyOS Library home">
        <StudyOSLogo size={34} className="brand-logo" priority />
        <span>StudyOS <strong>Library</strong></span>
      </Link>
      <nav className="topbar-nav" aria-label="Main navigation">
        <Link href="/">Library</Link>
        {user?.role === "admin" && <Link href="/admin">Admin</Link>}
      </nav>
      <div className="account-area">
        <span className="user-avatar" aria-hidden="true">
          {user?.displayName?.slice(0, 1).toUpperCase() ?? "U"}
        </span>
        <span className="account-name">{user?.displayName}</span>
        <button className="button button-quiet button-small" onClick={handleLogout}>
          Sign out
        </button>
      </div>
    </header>
  );
}
