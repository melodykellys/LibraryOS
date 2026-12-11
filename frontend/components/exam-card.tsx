import Link from "next/link";
import type { Exam } from "@/lib/types";

const examAccent: Record<Exam, string> = {
  NECO: "mint",
  WAEC: "blue",
  JAMB: "amber",
  BECE: "violet",
};

export function ExamCard({
  exam,
  total,
  production,
  sandbox,
}: {
  exam: Exam;
  total: number;
  production: number;
  sandbox: number;
}) {
  return (
    <Link href={`/${exam}`} className={`exam-card accent-${examAccent[exam]}`}>
      <div className="exam-card-top">
        <span className="exam-symbol">{exam.slice(0, 1)}</span>
        <span className="arrow-circle" aria-hidden="true">↗</span>
      </div>
      <h2>{exam}</h2>
      <p className="muted">{total} {total === 1 ? "file" : "files"} in your library</p>
      <div className="exam-card-stats">
        <span><i className="dot dot-production" /> Production <strong>{production}</strong></span>
        <span><i className="dot dot-sandbox" /> Sandbox <strong>{sandbox}</strong></span>
      </div>
    </Link>
  );
}
