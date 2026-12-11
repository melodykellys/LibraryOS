"use client";

import { useCallback, useEffect, useState } from "react";
import { apiRequest, getActivities } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { ActivityItem } from "@/lib/types";

function describeActivity(item: ActivityItem): string {
  const actor = item.actorName ?? "A user";
  if (item.action === "user_disabled") {
    return `${actor} disabled ${item.targetUserName ?? "a user"}'s account`;
  }
  const action = {
    added: "added",
    deleted: "deleted",
    restored: "restored",
    verified: "verified",
    user_disabled: "disabled",
  }[item.action];
  const fileLabel = `${item.exam ?? "Library"} / ${item.subject ?? "file"}`;
  if (item.action === "added" && item.questionCount !== null) {
    return `${actor} ${action} ${fileLabel}, ${item.questionCount} questions`;
  }
  return `${actor} ${action} ${fileLabel}`;
}

export function ActivityFeed() {
  const { token } = useAuth();
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [error, setError] = useState("");

  const insertActivity = useCallback((item: ActivityItem) => {
    setItems((current) => [item, ...current.filter((entry) => entry.id !== item.id)].slice(0, 50));
  }, []);

  useEffect(() => {
    if (!token) return;
    let closed = false;
    let source: EventSource | null = null;
    let reconnect: ReturnType<typeof setTimeout> | null = null;

    getActivities(token)
      .then((activities) => {
        if (!closed) setItems(activities);
      })
      .catch((cause: Error) => {
        if (!closed) setError(cause.message);
      });

    const connect = async () => {
      try {
        const { ticket } = await apiRequest<{ ticket: string }>("/api/activity/stream-ticket", {
          method: "POST",
          token,
        });
        if (closed) return;
        source = new EventSource(
          `${process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "")}/api/activity/stream?ticket=${encodeURIComponent(ticket)}`,
        );
        source.addEventListener("activity:new", (event) => {
          try {
            insertActivity(JSON.parse((event as MessageEvent<string>).data) as ActivityItem);
          } catch {
            setError("Received an unreadable activity update.");
          }
        });
        source.onerror = () => {
          source?.close();
          source = null;
          if (!closed && !reconnect) {
            reconnect = setTimeout(() => {
              reconnect = null;
              void connect();
            }, 1500);
          }
        };
      } catch (cause) {
        if (!closed) {
          setError(cause instanceof Error ? cause.message : "Could not connect to activity feed.");
          reconnect = setTimeout(() => {
            reconnect = null;
            void connect();
          }, 5000);
        }
      }
    };

    void connect();
    return () => {
      closed = true;
      source?.close();
      if (reconnect) clearTimeout(reconnect);
    };
  }, [insertActivity, token]);

  return (
    <section className="panel activity-panel" aria-label="Recent activity">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">LIVE UPDATES</p>
          <h2>Recent activity</h2>
        </div>
        <span className="live-indicator"><i /> Live</span>
      </div>
      {error && <p className="inline-notice notice-error">{error}</p>}
      {items.length === 0 ? (
        <div className="empty-activity">
          <span className="empty-icon">◷</span>
          <p>No activity yet</p>
          <span>Uploads and admin updates will appear here.</span>
        </div>
      ) : (
        <ol className="activity-list">
          {items.map((item) => (
            <li className="activity-item" key={item.id}>
              <span className={`activity-icon activity-${item.action}`}>
                {item.action === "added" ? "+" : item.action === "deleted" ? "−" : item.action === "verified" ? "✓" : "↻"}
              </span>
              <div>
                <p>{describeActivity(item)}</p>
                <time dateTime={item.createdAt}>
                  {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.createdAt))}
                </time>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
