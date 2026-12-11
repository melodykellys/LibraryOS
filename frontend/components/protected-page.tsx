"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { AppHeader } from "./app-header";

export function ProtectedPage({
  children,
  adminOnly = false,
}: {
  children: ReactNode;
  adminOnly?: boolean;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
    if (!loading && user && adminOnly && user.role !== "admin") router.replace("/");
  }, [adminOnly, loading, router, user]);

  if (loading || !user || (adminOnly && user.role !== "admin")) {
    return (
      <main className="center-stage">
        <div className="loading-mark" />
        <p>Loading your library…</p>
      </main>
    );
  }

  return (
    <>
      <AppHeader />
      {children}
    </>
  );
}
