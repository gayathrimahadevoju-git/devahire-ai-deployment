import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ChartNoAxesCombined,
  MessageCircle,
  Target,
  TrendingUp,
} from "lucide-react";
import { supabase } from "../supabase";

type Evaluation = {
  session_id: string;
  overall_score: number | null;
  scores: Record<string, unknown> | null;
  strengths: string[] | null;
  improvements: string[] | null;
  feedback: string | null;
  created_at: string | null;
};

type Session = {
  id: string;
  created_at: string;
  status: string | null;
};

type TrendPoint = {
  id: string;
  label: string;
  score: number;
  date: number;
};

type Dimension = {
  key: string;
  label: string;
  score: number;
};

export const Route = createFileRoute("/performance")({
  head: () => ({
    meta: [
      { title: "Performance | DevaHire AI" },
      {
        name: "description",
        content: "Your real interview practice performance and progress.",
      },
      { property: "og:title", content: "Performance | DevaHire AI" },
      {
        property: "og:description",
        content: "Track your interview practice performance and progress.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PerformancePage,
});

function toScore(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(0, Math.min(100, value));
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.max(0, Math.min(100, parsed));
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const candidate of [record.score, record.value, record.rating]) {
      const parsed = toScore(candidate);
      if (parsed !== null) return parsed;
    }
  }
  return null;
}

function humanize(value: string) {
  return value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getDimensionLabel(key: string) {
  const normalized = key.toLowerCase().replace(/[_\s-]+/g, "");
  const known: Record<string, string> = {
    answerrelevance: "Answer relevance",
    relevance: "Answer relevance",
    communication: "Communication",
    technicalknowledge: "Technical knowledge",
    technical: "Technical knowledge",
    clarity: "Clarity",
    confidence: "Confidence",
    problemsolving: "Problem solving",
    problemsolvingskills: "Problem solving",
    problemsolvingability: "Problem solving",
    roleknowledge: "Role knowledge",
    structure: "Answer structure",
  };
  return known[normalized] ?? humanize(key);
}

function getDimensions(evaluations: Evaluation[]): Dimension[] {
  const totals = new Map<string, { total: number; count: number }>();

  for (const evaluation of evaluations) {
    const scores = evaluation.scores;
    if (!scores || typeof scores !== "object" || Array.isArray(scores)) continue;

    for (const [key, rawValue] of Object.entries(scores)) {
      const score = toScore(rawValue);
      if (score === null) continue;
      const current = totals.get(key) ?? { total: 0, count: 0 };
      current.total += score;
      current.count += 1;
      totals.set(key, current);
    }
  }

  return [...totals.entries()]
    .map(([key, value]) => ({
      key,
      label: getDimensionLabel(key),
      score: Math.round(value.total / value.count),
    }))
    .sort((a, b) => b.score - a.score);
}

function getWeekStart(date: Date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  const mondayOffset = (result.getDay() + 6) % 7;
  result.setDate(result.getDate() - mondayOffset);
  return result;
}

function PerformancePage() {
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadPerformance() {
      setLoading(true);
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (!active) return;
      if (authError || !user) {
        setError("Please sign in again to view your performance.");
        setLoading(false);
        return;
      }

      const { data: sessionRows, error: sessionError } = await supabase
        .from("interview_sessions")
        .select("id, created_at, status")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true });

      if (!active) return;
      if (sessionError) {
        console.error("Performance sessions load error:", sessionError.message);
        setError("Unable to load your interview sessions. Please refresh.");
        setLoading(false);
        return;
      }

      const loadedSessions = (sessionRows ?? []) as Session[];
      setSessions(loadedSessions);

      if (loadedSessions.length === 0) {
        setEvaluations([]);
        setLoading(false);
        return;
      }

      const sessionIds = loadedSessions.map((session) => session.id);
      const { data: evaluationRows, error: evaluationError } = await supabase
        .from("interview_evaluations")
        .select(
          "session_id, overall_score, scores, strengths, improvements, feedback, created_at",
        )
        .in("session_id", sessionIds)
        .order("created_at", { ascending: true });

      if (!active) return;
      if (evaluationError) {
        console.error("Performance evaluations load error:", evaluationError.message);
        setError("Unable to load your evaluation results. Please refresh.");
        setLoading(false);
        return;
      }

      setEvaluations((evaluationRows ?? []) as Evaluation[]);
      setLoading(false);
    }

    loadPerformance();
    return () => {
      active = false;
    };
  }, []);

  const validEvaluations = useMemo(
    () =>
      evaluations
        .filter((item) => toScore(item.overall_score) !== null)
        .sort(
          (a, b) =>
            new Date(a.created_at ?? 0).getTime() -
            new Date(b.created_at ?? 0).getTime(),
        ),
    [evaluations],
  );

  const averageScore = validEvaluations.length
    ? Math.round(
        validEvaluations.reduce(
          (total, item) => total + (toScore(item.overall_score) ?? 0),
          0,
        ) / validEvaluations.length,
      )
    : null;

  const trendPoints: TrendPoint[] = validEvaluations.slice(-6).map((item, index) => {
    const timestamp = new Date(item.created_at ?? Date.now()).getTime();
    return {
      id: `${item.session_id}-${index}`,
      label: new Date(timestamp).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
      }).toUpperCase(),
      score: toScore(item.overall_score) ?? 0,
      date: timestamp,
    };
  });

  const scoreChange =
    validEvaluations.length >= 2
      ? (toScore(validEvaluations[validEvaluations.length - 1].overall_score) ?? 0) -
        (toScore(validEvaluations[0].overall_score) ?? 0)
      : null;

  const dimensions = useMemo(() => getDimensions(validEvaluations), [validEvaluations]);

  const weekStart = getWeekStart(new Date());
  const today = new Date();
  const practicedDays = new Set(
    sessions
      .map((session) => new Date(session.created_at))
      .filter((date) => !Number.isNaN(date.getTime()) && date >= weekStart && date <= today)
      .map((date) => date.getDay()),
  );
  const weekDays = [
    { short: "M", day: 1 },
    { short: "T", day: 2 },
    { short: "W", day: 3 },
    { short: "T", day: 4 },
    { short: "F", day: 5 },
    { short: "S", day: 6 },
    { short: "S", day: 0 },
  ];

  const completedCount = validEvaluations.length;
  const bestScore = validEvaluations.length
    ? Math.max(...validEvaluations.map((item) => toScore(item.overall_score) ?? 0))
    : null;

  const dimensionIcons = [Target, MessageCircle, ChartNoAxesCombined];

  return (
    <div className="page-stack">
      <header className="page-intro">
        <div>
          <div className="eyebrow">PROGRESS OVER PERFECTION</div>
          <h1>Performance</h1>
          <p>Track your interview results and see how your skills develop with every practice session.</p>
        </div>
        <span className="sample-tag sample-tag-soft">YOUR PERFORMANCE</span>
      </header>

      {error && (
        <div className="sample-notice" role="alert">
          <span className="sample-notice-mark">!</span>
          <span>{error}</span>
        </div>
      )}

      <section className="performance-overview">
        <article className="surface-card performance-score">
          <div className="performance-score-top">
            <div>
              <div className="eyebrow">OVERALL PRACTICE SCORE</div>
              <h2>{loading ? "Loading your progress..." : averageScore === null ? "Your progress starts here." : "Every practice builds progress."}</h2>
            </div>
            <span className="summary-icon"><ChartNoAxesCombined size={17} /></span>
          </div>
          <div className="score-display">
            <strong>{loading ? "—" : averageScore ?? "—"}</strong>
            <span>/100</span>
            {scoreChange !== null && (
              <span className="score-gain">
                <TrendingUp size={14} />
                {scoreChange > 0 ? "+" : ""}{scoreChange} points overall
              </span>
            )}
          </div>
          <div className="meter-track">
            <span style={{ width: `${averageScore ?? 0}%` }} />
          </div>
          <div className="score-scale">
            <span>{loading ? "Loading real evaluations" : `${completedCount} evaluated interview${completedCount === 1 ? "" : "s"}`}</span>
            <span>{averageScore === null ? "No score yet" : `${averageScore}%`}</span>
          </div>
          {!loading && averageScore === null && (
            <p className="subtle-note">Complete an interview and its evaluation to see your score here.</p>
          )}
        </article>

        <article className="surface-card practice-goal">
          <span className="summary-icon"><Target size={17} /></span>
          <div className="eyebrow">PRACTICE CONSISTENCY</div>
          <h2>{loading ? "Loading activity..." : "Keep showing up."}</h2>
          <p>Your interview sessions started this week, based on your saved practice history.</p>
          <div className="goal-days" aria-label="Practice activity this week">
            {weekDays.map((item, index) => (
              <span
                key={`${item.short}-${index}`}
                className={practicedDays.has(item.day) ? "goal-day goal-day-filled" : "goal-day"}
                title={item.short}
              >
                {item.short}
              </span>
            ))}
          </div>
          <div className="goal-caption">
            {loading ? "Loading weekly activity" : `${practicedDays.size} of 7 days with practice this week`}
          </div>
        </article>
      </section>

      <section className="surface-card trend-card">
        <div className="card-heading-row">
          <div>
            <div className="eyebrow">OVER TIME</div>
            <h2>Practice score trend</h2>
          </div>
          {trendPoints.length > 0 && (
            <span className="chart-legend"><i /> Your score</span>
          )}
        </div>
        {loading ? (
          <p className="subtle-note">Loading your evaluation history...</p>
        ) : trendPoints.length === 0 ? (
          <div className="empty-state">
            <p>No evaluated interviews yet.</p>
            <span>Your real score trend will appear here after your first completed evaluation.</span>
          </div>
        ) : (
          <div className="trend-chart" role="img" aria-label="Your latest interview evaluation scores over time">
            {trendPoints.map((item) => (
              <div className="chart-column" key={item.id}>
                <span className="chart-value">{item.score}</span>
                <div className="chart-track">
                  <span style={{ height: `${Math.max(item.score, 3)}%` }} />
                </div>
                <small>{item.label}</small>
              </div>
            ))}
          </div>
        )}
        <div className="chart-disclaimer">
          {trendPoints.length ? "Based on your saved interview evaluations" : "Scores appear after an interview has been evaluated"}
        </div>
      </section>

      <section className="performance-dimensions">
        {loading ? (
          <article className="surface-card dimension-card">
            <p>Loading evaluation dimensions...</p>
          </article>
        ) : dimensions.length === 0 ? (
          <article className="surface-card dimension-card">
            <span className="summary-icon"><Target size={17} /></span>
            <div className="eyebrow">SKILL BREAKDOWN</div>
            <h2>No skill scores yet</h2>
            <p>Skill-level results will appear here when your interview evaluations include category scores.</p>
          </article>
        ) : (
          dimensions.map((dimension, index) => {
            const Icon = dimensionIcons[index % dimensionIcons.length];
            return (
              <article className="surface-card dimension-card" key={dimension.key}>
                <span className="summary-icon"><Icon size={17} /></span>
                <div className="eyebrow">{dimension.label.toUpperCase()}</div>
                <strong>{dimension.score}<span>/100</span></strong>
                <div className="meter-track">
                  <span style={{ width: `${dimension.score}%` }} />
                </div>
                <p>Average across your available evaluations</p>
              </article>
            );
          })
        )}
      </section>

      <div className="page-actions">
        <span className="subtle-note">
          {loading
            ? "Loading your saved performance data."
            : `${sessions.length} saved interview session${sessions.length === 1 ? "" : "s"} · ${bestScore === null ? "No evaluated score yet" : `Best score: ${bestScore}/100`}`}
        </span>
        <Link className="text-link" to="/history">
          View interview history <ArrowRight size={14} />
        </Link>
      </div>
    </div>
  );
}
