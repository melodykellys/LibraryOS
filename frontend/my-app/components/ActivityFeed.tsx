"use client";

import { useEffect, useState } from "react";
import { Activity, CheckCircle2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { API_URL, getToken } from "@/lib/api";
import type { ActivityItem } from "@/lib/types";

export function ActivityFeed() {
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = getToken();
    fetch(`${API_URL}/api/activity?limit=50`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Unable to load activity (${response.status})`);
        return response.json();
      })
      .then((data) => setItems(data.activity || []))
      .catch((err) => setError(err.message));

    const stream = new EventSource(
      `${API_URL}/api/activity/stream${token ? `?token=${encodeURIComponent(token)}` : ""}`,
    );
    const handleNew = (event: MessageEvent) => {
      try {
        const item = JSON.parse(event.data) as ActivityItem;
        setItems((current) => [item, ...current.filter((entry) => entry.id !== item.id)].slice(0, 50));
      } catch {
        // Ignore malformed stream events.
      }
    };
    stream.addEventListener("activity:new", handleNew);
    stream.onerror = () => setError("Live activity connection interrupted");
    return () => {
      stream.removeEventListener("activity:new", handleNew);
      stream.close();
    };
  }, []);

  function format(item: ActivityItem) {
    if (item.action === "deleted") return `${item.actorName} deleted ${item.exam} / ${item.subject}`;
    if (item.action === "restored") return `${item.actorName} restored ${item.exam} / ${item.subject}`;
    if (item.action === "verified") return `${item.actorName} verified ${item.exam} / ${item.subject}`;
    return `${item.actorName} added ${item.exam} / ${item.subject}${item.questionCount ? `, ${item.questionCount} questions` : ""}`;
  }

  return (
    <aside className="rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4 dark:border-zinc-800">
        <Activity className="h-4 w-4 text-indigo-500" />
        <h2 className="font-semibold">Activity</h2>
      </div>
      {error && <p className="px-5 pt-4 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="max-h-[540px] overflow-y-auto">
        {items.length === 0 && !error && (
          <p className="px-5 py-8 text-center text-sm text-slate-500">No activity yet</p>
        )}
        {items.map((item) => (
          <div key={item.id} className="flex gap-3 border-b border-slate-100 px-5 py-4 last:border-0 dark:border-zinc-800">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-zinc-900 dark:text-zinc-300">
              {item.action === "added" && <Plus className="h-4 w-4" />}
              {item.action === "deleted" && <Trash2 className="h-4 w-4" />}
              {item.action === "restored" && <RotateCcw className="h-4 w-4" />}
              {item.action === "verified" && <CheckCircle2 className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <p className="text-sm leading-5">{format(item)}</p>
              <p className="mt-1 text-xs text-slate-400">
                {new Date(item.createdAt).toLocaleString()}
              </p>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
