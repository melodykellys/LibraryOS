"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Library } from "lucide-react";
import { API_URL, apiFetch, getToken } from "@/lib/api";
import type { User } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (getToken()) router.replace("/");
  }, [router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const path = mode === "login" ? "/auth/login" : "/auth/register";
      const body = mode === "login"
        ? { email, password }
        : { name, email, password };
      const data = await apiFetch<{ token: string; user: User }>(path, {
        method: "POST",
        body: JSON.stringify(body),
      });
      localStorage.setItem("studyos_token", data.token);
      localStorage.setItem("studyos_user", JSON.stringify(data.user));
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to authenticate");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-8">
        <div className="mb-7 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Library className="h-5 w-5" />
          </span>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h1 className="font-bold">StudyOS Library</h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </p>
          </div>
        </div>
        <div className="mb-6 grid grid-cols-2 rounded-lg bg-slate-100 p-1 dark:bg-zinc-900">
          {(["login", "register"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => { setMode(item); setError(""); }}
              className={`rounded-md px-3 py-2 text-sm font-medium capitalize ${
                mode === item
                  ? "bg-white shadow-sm dark:bg-zinc-800"
                  : "text-slate-500 dark:text-zinc-400"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-4">
          {mode === "register" && (
            <label className="block text-sm font-medium">
              Display name
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-transparent px-3 outline-none focus:border-indigo-500 dark:border-zinc-800"
              />
            </label>
          )}
          <label className="block text-sm font-medium">
            Email
            <input
              required
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-transparent px-3 outline-none focus:border-indigo-500 dark:border-zinc-800"
            />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input
              required
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 bg-transparent px-3 outline-none focus:border-indigo-500 dark:border-zinc-800"
            />
          </label>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Please wait..." : mode === "login" ? "Login" : "Register"}
          </button>
        </form>
        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <div className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" /> OR <div className="h-px flex-1 bg-slate-200 dark:bg-zinc-800" />
        </div>
        <a
          href={`${API_URL}/auth/google`}
          className="flex h-11 w-full items-center justify-center rounded-lg border border-slate-200 text-sm font-medium hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
        >
          Continue with Google
        </a>
      </div>
    </main>
  );
}
