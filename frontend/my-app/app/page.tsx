
"use client";

import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { ExamCard } from "@/components/Examcard";
import { ActivityFeed } from "@/components/ActivityFeed";
import { apiFetch, getToken } from "@/lib/api";
import type { Exam, FileRecord, User } from "@/lib/types";


const exams: Exam[] = ["NECO", "WAEC", "JAMB", "BECE"];

type ExamCounts = Record<Exam, { production: number; sandbox: number }>;

const initialCounts: ExamCounts = {
  NECO: { production: 0, sandbox: 0 },
  WAEC: { production: 0, sandbox: 0 },
  JAMB: { production: 0, sandbox: 0 },
  BECE: { production: 0, sandbox: 0 },
};

export default function Home() {
  const [counts, setCounts] = useState(initialCounts);
  const [error, setError] = useState("");
  const [userName, setUserName] = useState("");

  useEffect(() => {
    if (!getToken()) return;

    const storedUser = localStorage.getItem("studyos_user");
    if (storedUser) {
      try {
        const user = JSON.parse(storedUser) as User;
        setUserName(user.name);
      } catch {
        localStorage.removeItem("studyos_user");
      }
    }

    let cancelled = false;
    apiFetch<{ user: User }>("/auth/me")
      .then(({ user }) => {
        if (cancelled) return;
        setUserName(user.name);
        localStorage.setItem("studyos_user", JSON.stringify(user));
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load your profile");
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadCounts() {
      try {
        const results = await Promise.all(
          exams.map(async (exam) => {
            const [json, pdf] = await Promise.all([
              apiFetch<{ files: FileRecord[] }>(
                `/api/files?exam=${exam}&type=json&status=active`,
              ),
              apiFetch<{ files: FileRecord[] }>(
                `/api/files?exam=${exam}&type=pdf&status=active`,
              ),
            ]);

            return [
              exam,
              { production: json.files.length, sandbox: pdf.files.length },
            ] as const;
          }),
        );

        if (!cancelled) {
          setCounts((current) => {
            const next = { ...current };
            results.forEach(([exam, examCounts]) => {
              next[exam] = examCounts;
            });
            return next;
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load file counts");
        }
      }
    }

    void loadCounts();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main>
      <Navbar />

      <div className="mx-8 mt-6">
        <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
          Exam Library
        </p>
        {userName && (
          <p className="text-right text-lg font-bold">Welcome, {userName}</p>
        )}

        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
          Browse question banks
        </h1>
      </div>

      {error && <p className="mx-8 mt-4 text-sm text-red-600">{error}</p>}

      <div className="mx-8 mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-4 sm:grid-cols-2">
          {exams.map((exam) => (
            <ExamCard
              key={exam}
              exam={exam}
              counts={counts[exam]}
            />
          ))}
        </div>

        <ActivityFeed />
      </div>
    </main>
  );
}

