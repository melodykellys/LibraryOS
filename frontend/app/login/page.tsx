"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { apiRequest, apiUrl, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { User } from "@/lib/types";
import { StudyOSLogo } from "@/components/studyos-logo";

function LoginForm() {
  const router = useRouter();
  const { user, loading: authLoading, acceptSession } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!authLoading && user) router.replace("/");
  }, [authLoading, router, user]);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("code");
    if (!code) return;
    window.history.replaceState({}, "", "/login");
    setBusy(true);
    apiRequest<{ token: string; user: User }>("/auth/google/exchange", {
      method: "POST",
      body: JSON.stringify({ code }),
      skipAuthRedirect: true,
    })
      .then(async (session) => {
        await acceptSession(session.token, session.user);
        router.replace("/");
      })
      .catch((cause: Error) => setError(cause.message))
      .finally(() => setBusy(false));
  }, [acceptSession, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const route = mode === "login" ? "/auth/login" : "/auth/register";
      const body =
        mode === "login"
          ? { email, password }
          : { displayName, email, password };
      const session = await apiRequest<{ token: string; user: User }>(route, {
        method: "POST",
        body: JSON.stringify(body),
        skipAuthRedirect: true,
      });
      await acceptSession(session.token, session.user);
      router.replace("/");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setNotice("An account already uses this email. Switch to sign in.");
      } else {
        setError(cause instanceof Error ? cause.message : "Could not sign in.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (!authLoading && user) return null;

  return (
    <main className="auth-page">
      <section className="auth-aside">
        <Link href="/" className="brand auth-brand">
          <StudyOSLogo size={38} className="brand-logo" priority />
          <span>StudyOS <strong>Library</strong></span>
        </Link>
        <div className="auth-aside-copy">
          <span className="auth-illustration" aria-hidden="true">
            <StudyOSLogo size={88} className="auth-hero-logo" />
          </span>
          <p className="eyebrow">A BETTER WAY TO PREPARE</p>
          <h1>One library.<br />Every possibility.</h1>
          <p>Share trusted question banks and syllabus resources with your learning community.</p>
        </div>
        <span className="auth-aside-foot">Built for curious minds.</span>
      </section>
      <section className="auth-main">
        <div className="auth-card">
          <p className="eyebrow">{mode === "login" ? "WELCOME BACK" : "JOIN THE LIBRARY"}</p>
          <h2>{mode === "login" ? "Sign in to your account" : "Create your account"}</h2>
          <p className="muted">{mode === "login" ? "Pick up where your learning left off." : "Your next great study session starts here."}</p>
          <div className="auth-tabs" role="tablist">
            <button className={mode === "login" ? "auth-tab auth-tab-active" : "auth-tab"} onClick={() => { setMode("login"); setError(""); setNotice(""); }} role="tab" aria-selected={mode === "login"}>Sign in</button>
            <button className={mode === "register" ? "auth-tab auth-tab-active" : "auth-tab"} onClick={() => { setMode("register"); setError(""); setNotice(""); }} role="tab" aria-selected={mode === "register"}>Create account</button>
          </div>
          <form className="auth-form" onSubmit={submit}>
            {mode === "register" && (
              <label className="form-field">
                <span>Display name</span>
                <input className="text-input" value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" required maxLength={100} />
              </label>
            )}
            <label className="form-field">
              <span>Email address</span>
              <input className="text-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
            </label>
            <label className="form-field">
              <span>Password</span>
              <input className="text-input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "register" ? 12 : 1} />
              {mode === "register" && <small>Use at least 12 characters.</small>}
            </label>
            {error && <p className="inline-notice notice-error" role="alert">{error}</p>}
            {notice && <p className="inline-notice notice-info">{notice}</p>}
            <button className="button button-primary button-wide" type="submit" disabled={busy}>
              {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
              {!busy && <span aria-hidden="true">→</span>}
            </button>
          </form>
          <div className="auth-divider"><span>or continue with</span></div>
          <a className="button button-google button-wide" href={apiUrl("/auth/google")}>
            <span className="google-mark">G</span> Continue with Google
          </a>
          <p className="auth-terms">By continuing, you agree to use shared study resources responsibly.</p>
        </div>
        <span className="mobile-auth-brand">
          <StudyOSLogo size={24} className="mobile-brand-logo" />
          StudyOS Library <span>·</span> Learning, shared.
        </span>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="center-stage"><div className="loading-mark" /><p>Loading sign-in…</p></main>}>
      <LoginForm />
    </Suspense>
  );
}
