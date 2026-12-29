
import { useCallback, useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  FileText,
  Gauge,
  Sparkles,
} from "lucide-react";
import { supabase } from "../supabase";

type InterviewSession = {
  id: string;
  job_role: string;
  status: string;
  created_at: string;
};

type InterviewEvaluation = {
  session_id: string;
  overall_score: number;
  created_at: string;
};

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard | DevaHire AI" },
      {
        name: "description",
        content: "Your personal AI interview practice dashboard.",
      },
    ],
  }),
  component: Index,
});

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function Index() {
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [evaluations, setEvaluations] = useState<InterviewEvaluation[]>([]);
  const [resumeCount, setResumeCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [
        { data: sessionData, error: sessionError },
        { data: evaluationData, error: evaluationError },
        { count, error: resumeError },
      ] = await Promise.all([
        supabase
          .from("interview_sessions")
          .select("id, job_role, status, created_at")
          .order("created_at", { ascending: false }),

        supabase
          .from("interview_evaluations")
          .select("session_id, overall_score, created_at")
          .order("created_at", { ascending: true }),

        supabase
          .from("resumes")
          .select("id", { count: "exact", head: true }),
      ]);

      if (sessionError) throw sessionError;
      if (evaluationError) throw evaluationError;
      if (resumeError) throw resumeError;

      setSessions(sessionData ?? []);
      setEvaluations(evaluationData ?? []);
      setResumeCount(count ?? 0);
    } catch (err) {
      console.error("Dashboard loading error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load dashboard information.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const completedSessions = sessions.filter(
    (session) => session.status === "completed",
  );

  const uniqueRoles = new Set(
    sessions.map((session) => session.job_role).filter(Boolean),
  ).size;

  // Use the latest evaluation for each interview.
  const evaluationBySession = new Map<string, InterviewEvaluation>();

  for (const evaluation of evaluations) {
    evaluationBySession.set(evaluation.session_id, evaluation);
  }

  const scoredEvaluations = Array.from(evaluationBySession.values());

  const averageScore =
    scoredEvaluations.length > 0
      ? Math.round(
          scoredEvaluations.reduce(
            (total, evaluation) => total + Number(evaluation.overall_score),
            0,
          ) / scoredEvaluations.length,
        )
      : null;

  const chronologicalScores = [...scoredEvaluations].sort(
    (a, b) =>
      new Date(a.created_at).getTime() -
      new Date(b.created_at).getTime(),
  );

  const improvement =
    chronologicalScores.length >= 2
      ? Math.round(
          Number(
            chronologicalScores[chronologicalScores.length - 1].overall_score,
          ) - Number(chronologicalScores[0].overall_score),
        )
      : null;

  const latestSession = sessions[0];

  const stats = [
    {
      label: "Interviews completed",
      value: String(completedSessions.length),
      detail: `${sessions.length} saved sessions`,
      icon: BriefcaseBusiness,
      change: "Your interview activity",
    },
    {
      label: "Average score",
      value: averageScore === null ? "—" : String(averageScore),
      suffix: averageScore === null ? "" : "/100",
      detail: `${scoredEvaluations.length} evaluated interviews`,
      icon: Gauge,
      change: "Based on saved evaluations",
    },
    {
      label: "Improvement",
      value:
        improvement === null
          ? "—"
          : `${improvement > 0 ? "+" : ""}${improvement}`,
      suffix: improvement === null ? "" : " pts",
      detail: "Latest score compared with first score",
      icon: ArrowUpRight,
      change:
        improvement === null
          ? "Complete another evaluated interview"
          : improvement > 0
            ? "Your score has improved"
            : improvement < 0
              ? "An opportunity to improve"
              : "Your score is unchanged",
    },
    {
      label: "Roles practised",
      value: String(uniqueRoles).padStart(2, "0"),
      detail: "Unique job roles",
      icon: FileText,
      change: "Explore another role",
    },
  ];

  const recentSessions = sessions.slice(0, 3);

  return (
    <div className="page-stack">
      <section className="welcome-panel">
        <div className="welcome-copy">
          <div className="eyebrow eyebrow-on-dark">
            <span className="eyebrow-dot" />
            YOUR NEXT OPPORTUNITY STARTS HERE
          </div>

          <h1>
            Make your next interview
            <br className="desktop-break" /> your best one.
          </h1>

          <p>
            Build confidence through focused practice. Start with a role,
            and take it one thoughtful answer at a time.
          </p>

          <div className="welcome-actions">
            <Link className="button button-gold" to="/start-interview">
              Start a new interview
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <span className="welcome-note">
              <Sparkles size={14} aria-hidden="true" />
              Your practice space, at your pace
            </span>
          </div>
        </div>

        <div className="welcome-mark" aria-hidden="true">
          <div className="orbit orbit-outer" />
          <div className="orbit orbit-inner" />
          <div className="welcome-medallion">
            <span>AI</span>
            <small>INTERVIEWER</small>
          </div>
          <span className="medallion-caption">PRACTICE WITH PURPOSE</span>
        </div>
      </section>

      {error && (
        <div className="sample-notice" role="alert">
          <span>
            Dashboard data could not be loaded: {error}
          </span>
          <button className="text-link" onClick={() => void loadDashboard()}>
            Retry
          </button>
        </div>
      )}

      <section className="stat-grid" aria-label="Your interview statistics">
        {stats.map((stat, index) => {
          const Icon = stat.icon;

          return (
            <article className="stat-card" key={stat.label}>
              <div className="stat-topline">
                <span>{stat.label}</span>
                <span className={`stat-icon stat-icon-${index}`}>
                  <Icon size={17} aria-hidden="true" />
                </span>
              </div>

              <div className="stat-number">
                {loading ? "…" : stat.value}
                <span className="stat-suffix">{stat.suffix}</span>
              </div>

              <div className="stat-foot">
                <span>{loading ? "Loading..." : stat.detail}</span>
                <span className="stat-change">
                  {loading ? "" : stat.change}
                </span>
              </div>
            </article>
          );
        })}
      </section>

      <div className="dashboard-grid">
        <section className="surface-card recent-card">
          <div className="card-heading-row">
            <div>
              <div className="eyebrow">A LITTLE MOMENTUM</div>
              <h2>Recent practice</h2>
            </div>

            <div className="welcome-actions">
              <button
                className="text-link"
                onClick={() => void loadDashboard()}
                disabled={loading}
              >
                Refresh
              </button>
              <Link className="text-link" to="/history">
                View history <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">ROLE</th>
                  <th scope="col">STATUS</th>
                  <th scope="col">DATE</th>
                  <th scope="col">SCORE</th>
                  <th scope="col">
                    <span className="sr-only">Report</span>
                  </th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5}>Loading your interviews...</td>
                  </tr>
                ) : recentSessions.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      No interviews yet. Start your first interview!
                    </td>
                  </tr>
                ) : (
                  recentSessions.map((session) => {
                    const evaluation = evaluationBySession.get(session.id);

                    return (
                      <tr key={session.id}>
                        <td>
                          <span className="role-cell-icon">
                            <BriefcaseBusiness
                              size={15}
                              aria-hidden="true"
                            />
                          </span>
                          <span>{session.job_role}</span>
                        </td>

                        <td>{session.status}</td>

                        <td>{formatDate(session.created_at)}</td>

                        <td>
                          {evaluation ? (
                            <span className="score-pill">
                              {evaluation.overall_score}
                            </span>
                          ) : (
                            "Pending"
                          )}
                        </td>

                        <td>
                          {evaluation && (
                            <Link
                              className="row-action"
                              to="/report"
                              search={{ sessionId: session.id }}
                              aria-label={`View report for ${session.job_role}`}
                            >
                              <ArrowRight size={16} />
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="table-footer">
            <span>
              {loading
                ? "Loading..."
                : `Showing ${recentSessions.length} of ${sessions.length} saved sessions`}
            </span>
            <ArrowDownRight size={15} aria-hidden="true" />
          </div>
        </section>

        <aside className="side-stack">
          <section className="surface-card progress-card">
            <div className="card-heading-row">
              <div>
                <div className="eyebrow">YOUR RHYTHM</div>
                <h2>Preparation progress</h2>
              </div>
              <span className="sample-tag sample-tag-soft">LIVE DATA</span>
            </div>

            <div className="progress-summary">
              <div
                className="progress-ring"
                aria-label={`${completedSessions.length} completed interviews`}
              >
                <span>
                  {completedSessions.length}
                  <small> / 4</small>
                </span>
              </div>

              <div>
                <strong>
                  {completedSessions.length > 0
                    ? "Keep building momentum"
                    : "Your journey starts here"}
                </strong>
                <p>Every interview is an opportunity to improve.</p>
                <span className="subtle-note">
                  Based on your saved interviews
                </span>
              </div>
            </div>

            <div className="progress-track">
              <span
                style={{
                  width: `${Math.min(
                    (completedSessions.length / 4) * 100,
                    100,
                  )}%`,
                }}
              />
            </div>

            <div className="progress-labels">
              <span>Interview practice</span>
              <strong>{completedSessions.length} completed</strong>
            </div>
          </section>

          <section className="resume-card">
            <div className="resume-card-icon">
              <FileText size={18} aria-hidden="true" />
            </div>

            <div className="resume-card-copy">
              <div className="eyebrow">RESUME</div>
              <h2>Make practice more relevant</h2>
              <p>
                {loading
                  ? "Checking your saved resumes..."
                  : resumeCount > 0
                    ? `${resumeCount} resume(s) saved to your account.`
                    : "Upload a resume to generate personalised interview questions."}
              </p>
              <Link className="text-link" to="/resume">
                Open My Resume <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </section>
        </aside>
      </div>

      {latestSession && (
        <div className="subtle-note">
          Most recent interview: {formatDate(latestSession.created_at)}
        </div>
      )}
    </div>
  );
}
