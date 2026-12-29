
import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  FileText,
  Trash2,
  RefreshCw,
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
};

export const Route = createFileRoute("/history")({
  head: () => ({
    meta: [
      { title: "Interview History | DevaHire AI" },
      {
        name: "description",
        content: "View your interview sessions and evaluation results.",
      },
    ],
  }),
  component: HistoryPage,
});

function HistoryPage() {
  const navigate = useNavigate();

  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [generatingId, setGeneratingId] = useState("");
  const [deletingId, setDeletingId] = useState("");

  async function loadHistory() {
    try {
      setLoading(true);
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) throw new Error("Please sign in to view your history.");

      const { data, error: sessionsError } = await supabase
        .from("interview_sessions")
        .select("id, job_role, status, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (sessionsError) throw sessionsError;

      const records = (data ?? []) as InterviewSession[];
      setSessions(records);

      if (!records.length) {
        setScores({});
        return;
      }

      const { data: evaluations, error: evaluationError } = await supabase
        .from("interview_evaluations")
        .select("session_id, overall_score")
        .in("session_id", records.map((session) => session.id))
        .order("created_at", { ascending: false });

      if (evaluationError) throw evaluationError;

      const scoreMap: Record<string, number> = {};

      for (const evaluation of (evaluations ?? []) as InterviewEvaluation[]) {
        if (scoreMap[evaluation.session_id] === undefined) {
          scoreMap[evaluation.session_id] = evaluation.overall_score;
        }
      }

      setScores(scoreMap);
    } catch (err) {
      console.error("Interview history error:", err);
      setError(
        err instanceof Error ? err.message : "Unable to load interview history.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadHistory();
  }, []);

  async function generateEvaluation(sessionId: string) {
    try {
      setActionError("");
      setGeneratingId(sessionId);

      const { data, error } = await supabase.functions.invoke(
        "evaluate-interview",
        { body: { sessionId } },
      );

      if (error) {
        throw new Error(
          data?.error || error.message || "Evaluation generation failed.",
        );
      }

      if (!data?.ok) {
        throw new Error(data?.error || "The evaluation was not generated.");
      }

      await navigate({
        to: "/report",
        search: { sessionId },
      });
    } catch (err) {
      console.error("Evaluation generation error:", err);
      setActionError(
        err instanceof Error ? err.message : "Unable to generate evaluation.",
      );
    } finally {
      setGeneratingId("");
    }
  }

  async function deleteSession(session: InterviewSession) {
    const confirmed = window.confirm(
      `Delete this ${session.job_role} interview and its saved answers and evaluation? This cannot be undone.`,
    );

    if (!confirmed) return;

    try {
      setActionError("");
      setDeletingId(session.id);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) throw new Error("Please sign in again.");

      // Delete child records before the parent session.
      const { error: evaluationError } = await supabase
        .from("interview_evaluations")
        .delete()
        .eq("session_id", session.id);

      if (evaluationError) throw evaluationError;

      const { error: answersError } = await supabase
        .from("interview_answers")
        .delete()
        .eq("session_id", session.id);

      if (answersError) throw answersError;

      const { error: questionsError } = await supabase
        .from("interview_questions")
        .delete()
        .eq("session_id", session.id);

      if (questionsError) throw questionsError;

      const { error: sessionError } = await supabase
        .from("interview_sessions")
        .delete()
        .eq("id", session.id)
        .eq("user_id", user.id);

      if (sessionError) throw sessionError;

      await loadHistory();
    } catch (err) {
      console.error("Delete interview error:", err);
      setActionError(
        err instanceof Error
          ? err.message
          : "Unable to delete this interview.",
      );
    } finally {
      setDeletingId("");
    }
  }

  const rolesCount = new Set(sessions.map((session) => session.job_role)).size;

  const latestDate = sessions.length
    ? new Date(sessions[0].created_at).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

  return (
    <div className="page-stack">
      <header className="page-intro">
        <div>
          <div className="eyebrow">LOOK HOW FAR YOU'VE COME</div>
          <h1>Interview history</h1>
          <p>Revisit your practice sessions and interview reports.</p>
        </div>
        <Link className="button button-gold" to="/start-interview">
          Start a session <ArrowRight size={15} />
        </Link>
      </header>

      {loading ? (
        <section className="surface-card" style={{ padding: 32 }}>
          Loading your interview history...
        </section>
      ) : error ? (
        <section className="surface-card" style={{ padding: 32 }}>
          <strong>Unable to load interview history</strong>
          <p>{error}</p>
          <button className="button button-gold" onClick={() => void loadHistory()}>
            Try again
          </button>
        </section>
      ) : (
        <>
          <section className="history-summary">
            <article className="surface-card history-stat">
              <span className="summary-icon"><BriefcaseBusiness size={17} /></span>
              <div>
                <span>Practice sessions</span>
                <strong>{sessions.length}</strong>
                <small>Saved sessions</small>
              </div>
            </article>

            <article className="surface-card history-stat">
              <span className="summary-icon"><FileText size={17} /></span>
              <div>
                <span>Roles explored</span>
                <strong>{rolesCount}</strong>
                <small>Unique job roles</small>
              </div>
            </article>

            <article className="surface-card history-stat">
              <span className="summary-icon"><CalendarDays size={17} /></span>
              <div>
                <span>Latest session</span>
                <strong>{latestDate}</strong>
                <small>Most recent interview</small>
              </div>
            </article>
          </section>

          {actionError && (
            <section className="surface-card" style={{ padding: 16 }}>
              <strong>Action could not be completed</strong>
              <p>{actionError}</p>
            </section>
          )}

          <section className="surface-card history-table-card">
            <div className="card-heading-row">
              <div>
                <div className="eyebrow">YOUR SESSIONS</div>
                <h2>Previous practice</h2>
              </div>
              <button
                className="text-link"
                onClick={() => void loadHistory()}
                disabled={loading}
              >
                <RefreshCw size={14} /> Refresh
              </button>
            </div>

            {sessions.length === 0 ? (
              <div style={{ padding: 32, textAlign: "center" }}>
                <FileText size={30} />
                <h3>No interviews yet</h3>
                <p>Your interviews will appear here after you start practising.</p>
                <Link className="button button-gold" to="/start-interview">
                  Start your first interview <ArrowRight size={15} />
                </Link>
              </div>
            ) : (
              <>
                <div className="table-scroll">
                  <table className="data-table history-table">
                    <thead>
                      <tr>
                        <th>ROLE</th>
                        <th>STATUS</th>
                        <th>DATE</th>
                        <th>SCORE</th>
                        <th>REPORT</th>
                        <th>DELETE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessions.map((session) => (
                        <tr key={session.id}>
                          <td>
                            <span className="role-cell-icon">
                              <BriefcaseBusiness size={14} />
                            </span>
                            <span>{session.job_role}</span>
                          </td>
                          <td>
                            <span className="table-subline">
                              {session.status.replaceAll("_", " ")}
                            </span>
                          </td>
                          <td>
                            {new Date(session.created_at).toLocaleDateString(
                              "en-IN",
                              {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              },
                            )}
                          </td>
                          <td>
                            {scores[session.id] !== undefined ? (
                              <span className="score-pill">{scores[session.id]}</span>
                            ) : (
                              <span className="table-subline">
                                {session.status === "completed"
                                  ? "Evaluation pending"
                                  : "Not available"}
                              </span>
                            )}
                          </td>
                          <td>
                            {session.status === "completed" &&
                            scores[session.id] !== undefined ? (
                              <Link
                                className="row-action"
                                to="/report"
                                search={{ sessionId: session.id }}
                                aria-label={`View report for ${session.job_role}`}
                              >
                                <ArrowRight size={15} />
                              </Link>
                            ) : session.status === "completed" ? (
                              <button
                                className="text-link"
                                disabled={generatingId === session.id}
                                onClick={() => void generateEvaluation(session.id)}
                              >
                                {generatingId === session.id
                                  ? "Generating..."
                                  : "Generate evaluation"}
                              </button>
                            ) : (
                              <span className="table-subline">—</span>
                            )}
                          </td>
                          <td>
                            <button
                              className="row-action"
                              title="Delete interview"
                              aria-label={`Delete ${session.job_role} interview`}
                              disabled={
                                deletingId === session.id ||
                                generatingId === session.id
                              }
                              onClick={() => void deleteSession(session)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="table-footer">
                  <span>
                    Showing {sessions.length} saved session
                    {sessions.length === 1 ? "" : "s"}
                  </span>
                  <span>Live data · Supabase</span>
                </div>
              </>
            )}
          </section>

          <section className="info-panel">
            <div className="info-panel-icon"><FileText size={17} /></div>
            <div>
              <strong>Your interview progress</strong>
              <p>
                Generate an evaluation for a completed interview to view your
                score, strengths, improvement suggestions and answer reviews.
              </p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
