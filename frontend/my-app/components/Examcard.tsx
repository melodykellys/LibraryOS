"use client";

import Link from "next/link";
import { ArrowRight, Files } from "lucide-react";
import type { Exam } from "@/lib/types";

export function ExamCard({
  exam,
  counts,
}: {
  exam: Exam;
  counts: { production: number; sandbox: number };
}) {
  const total = counts.production + counts.sandbox;
  return (
    <Link
      href={`/${exam}`}
      className="group rounded-2xl border border-slate-200 p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md dark:border-zinc-800 dark:hover:border-indigo-700"
    >
      <div className="flex items-start justify-between">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400">
          <Files className="h-5 w-5" />
        </div>
        <ArrowRight className="h-5 w-5 text-slate-400 transition group-hover:translate-x-1 group-hover:text-indigo-500" />
      </div>
      <h2 className="mt-5 text-lg font-semibold">{exam}</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">{total} total files</p>
      <div className="mt-4 flex gap-2 text-xs">
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
          Production {counts.production}
        </span>
        <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-400">
          Sandbox {counts.sandbox}
        </span>
      </div>
    </Link>
  );
}
