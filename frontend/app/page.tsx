"use client";

import { useEffect, useState } from "react";
import { ActivityFeed } from "@/components/activity-feed";
import { ExamCard } from "@/components/exam-card";
import { ProtectedPage } from "@/components/protected-page";
import { getExamCounts } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { Exam, ExamCounts } from "@/lib/types";
import { StudyOSLogo } from "@/components/studyos-logo";

const exams: Exam[] = ["NECO", "WAEC", "JAMB", "BECE"];
const welcomeMessages = [
  "Good to see you",
  "What's on your study list today",
  "Let's get started",
  "Ready to learn something new",
  "Welcome back",
  "Let's make today count",
  "Your next study session starts here",
  "What are we learning today",
  "Great to have you here",
  "Your library is ready",
];

export default function HomePage() {
  const { token, user } = useAuth();
  const [counts, setCounts] = useState<ExamCounts | null>(null);
  const [error, setError] = useState("");
  const [welcomeMessage, setWelcomeMessage] = useState(welcomeMessages[0]);

  useEffect(() => {
    if (!token) return;
    getExamCounts(token).then(setCounts).catch((cause: Error) => setError(cause.message));
  }, [token]);

  useEffect(() => {
    if (!user) return;
    const messageIndex = Math.floor(Math.random() * welcomeMessages.length);
    setWelcomeMessage(welcomeMessages[messageIndex]);
  }, [user?.id]);

  return (
    <ProtectedPage>
      <main className="page-container">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">YOUR SHARED LIBRARY</p>
            <h1>{welcomeMessage}, {user?.displayName.split(" ")[0]}.</h1>
            <p className="welcome-copy">Find question banks and syllabus files, all in one place.</p>
          </div>
          <div className="welcome-mark"><StudyOSLogo size={108} className="welcome-logo" /></div>
        </section>
        {error && <p className="inline-notice notice-error">{error}</p>}
        <div className="section-title-row">
          <div>
            <p className="eyebrow">BROWSE BY EXAM</p>
            <h2>Exam collections</h2>
          </div>
          <span className="collection-count">04 collections</span>
        </div>
        <div className="home-grid">
          <section className="exam-grid">
            {exams.map((exam) => (
              <ExamCard
                key={exam}
                exam={exam}
                total={counts?.counts[exam] ?? 0}
                production={counts?.byType[exam].json ?? 0}
                sandbox={counts?.byType[exam].pdf ?? 0}
              />
            ))}
          </section>
          <ActivityFeed />
        </div>
        <footer className="page-footer">StudyOS Library <span>·</span> Keep learning together.</footer>
      </main>
    </ProtectedPage>
  );
}
