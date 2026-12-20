"use client";

import {
  Home,
  BookOpen,
  LogOut,
} from "lucide-react";
import { ModeToggle } from "@/components/ModeToggle";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { clearSession } from "@/lib/api";
import type { User } from "@/lib/types";

export default function Navbar() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const loadUser = () => {
      try {
        const stored = localStorage.getItem("studyos_user");
        setUser(stored ? (JSON.parse(stored) as User) : null);
      } catch {
        setUser(null);
      }
    };

    loadUser();
    window.addEventListener("storage", loadUser);
    return () => window.removeEventListener("storage", loadUser);
  }, []);

  async function uploadAvatar(file: File) {
    if (!file.type.startsWith("image/")) return;
    if (file.size > 2 * 1024 * 1024) return;

    const avatarUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

    setUser((current) => {
      if (!current) return current;
      const updated = { ...current, avatarUrl };
      localStorage.setItem("studyos_user", JSON.stringify(updated));
      return updated;
    });
  }

  function signOut() {
    clearSession();
    router.replace("/login");
  }

  const initials = user?.name
    ?.split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <nav aria-label="Primary navigation">
  <div className="w-full px-4 sm:px-6 lg:px-8">
    <div className="flex items-center h-16">
      <div className="flex items-center gap-3">
        <img
          className="h-8 w-8"
          src="https://studyos1.online/icon-logo.webp"
          alt="LibraryOS Logo"
        />
        <p
          className="font-bold text-2xl text-blue-400 dark:text-blue-200 space-x-1"
          style={{ textShadow: "0 0 5px #22d3ee, 0 0 14px #06b6d4" }}
        >
          studyOS
        </p>
      </div>

      <div className="flex items-center gap-4 ml-auto">
        <Link href="/">
          <Home size={22} />
        </Link>
        <Link href="/admin">
          <BookOpen size={22} />
        </Link>
        {user && (
          <>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="group relative h-9 w-9 overflow-hidden rounded-full border border-slate-200 bg-slate-100 transition hover:border-indigo-400 hover:ring-2 hover:ring-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:border-zinc-700 dark:bg-zinc-800"
              aria-label="Upload profile picture"
              title="Upload profile picture"
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-xs font-bold text-indigo-600 dark:text-indigo-300">
                  {initials || "U"}
                </span>
              )}
              <span className="absolute inset-0 bg-slate-950/45 opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadAvatar(file);
                event.target.value = "";
              }}
            />
          </>
        )}
        <button
          type="button"
          onClick={signOut}
          className="sign-out-button flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut size={22} />
          <span>Sign out</span>
        </button>
        <ModeToggle />
      </div>
    </div>
  </div>
</nav>
  );
}