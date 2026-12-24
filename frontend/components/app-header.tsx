"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useAuth } from "@/lib/auth-context";
import { StudyOSLogo } from "./studyos-logo";

export function AppHeader() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState("");

  useEffect(() => {
    if (!user) {
      setAvatar(null);
      return;
    }

    try {
      setAvatar(window.localStorage.getItem(`studyos-library-avatar:${user.id}`));
      setAvatarError("");
    } catch {
      setAvatarError("Profile picture storage is unavailable in this browser.");
    }
  }, [user?.id]);

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || !user) return;

    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
      setAvatarError("Choose a JPEG, PNG, WebP, or GIF image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError("Profile pictures must be 2 MB or smaller.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setAvatarError("Could not read that image. Please try another file.");
        return;
      }

      try {
        window.localStorage.setItem(`studyos-library-avatar:${user.id}`, reader.result);
        setAvatar(reader.result);
        setAvatarError("");
      } catch {
        setAvatarError("Could not save the profile picture in this browser.");
      }
    };
    reader.onerror = () => setAvatarError("Could not read that image. Please try another file.");
    reader.readAsDataURL(file);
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
        <button
          type="button"
          className="profile-avatar-trigger"
          aria-label="Change profile picture"
          title="Change profile picture"
          onClick={() => fileInputRef.current?.click()}
          disabled={!user}
        >
          {avatar ? (
            <Image src={avatar} alt="" width={34} height={34} unoptimized className="profile-avatar-image" />
          ) : (
            <span className="user-avatar" aria-hidden="true">
              {user?.displayName?.slice(0, 1).toUpperCase() ?? "U"}
            </span>
          )}
          <span className="avatar-edit-indicator" aria-hidden="true">
            <svg viewBox="0 0 16 16" fill="none">
              <path d="M8 3.25H4.75A1.5 1.5 0 0 0 3.25 4.75v6.5a1.5 1.5 0 0 0 1.5 1.5h6.5a1.5 1.5 0 0 0 1.5-1.5V8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              <path d="m7 9 5.85-5.85a1.06 1.06 0 0 1 1.5 1.5L8.5 10.5 6.5 11l.5-2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
        <input
          ref={fileInputRef}
          className="profile-picture-input"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          aria-label="Choose a profile picture"
          onChange={handleAvatarChange}
        />
        {avatarError && <span className="profile-picture-error" role="status">{avatarError}</span>}
        <span className="account-name">{user?.displayName}</span>
        <button className="button button-quiet button-small signout-button" onClick={handleLogout}>
          Sign out
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M3 8h9m-3.5-3.5L12 8l-3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </header>
  );
}
