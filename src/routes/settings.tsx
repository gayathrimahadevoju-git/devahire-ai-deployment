
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bell,
  Check,
  ChevronRight,
  CircleHelp,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { supabase } from "../supabase";

type Preferences = {
  weekly_reminder: boolean;
  interview_tips: boolean;
  weekly_reminder_day: string;
  weekly_reminder_time: string;
  one_time_reminder_at: string | null;
};

const defaults: Preferences = {
  weekly_reminder: false,
  interview_tips: true,
  weekly_reminder_day: "Monday",
  weekly_reminder_time: "09:00",
  one_time_reminder_at: null,
};

const days = [
  "Monday", "Tuesday", "Wednesday", "Thursday",
  "Friday", "Saturday", "Sunday",
];

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings | DevaHire AI" },
      { name: "description", content: "Manage your DevaHire AI account and preferences." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const [email, setEmail] = useState("");
  const [preferences, setPreferences] = useState<Preferences>(defaults);
  const [onceDate, setOnceDate] = useState("");
  const [onceTime, setOnceTime] = useState("09:00");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [testEmailSending, setTestEmailSending] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadSettings() {
      const { data: { user }, error: authError } =
        await supabase.auth.getUser();

      if (!active) return;

      if (authError || !user) {
        setMessage("Please sign in again to access your settings.");
        setLoading(false);
        return;
      }

      setEmail(user.email ?? "");

      const { data, error } = await supabase
        .from("user_preferences")
        .select(
          "weekly_reminder, interview_tips, weekly_reminder_day, weekly_reminder_time, one_time_reminder_at"
        )
        .eq("user_id", user.id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        console.error("Settings load error:", error.message);
        setMessage("Unable to load your preferences. Please refresh.");
      } else if (data) {
        const loaded: Preferences = {
          weekly_reminder: data.weekly_reminder,
          interview_tips: data.interview_tips,
          weekly_reminder_day: data.weekly_reminder_day ?? "Monday",
          weekly_reminder_time: (data.weekly_reminder_time ?? "09:00").slice(0, 5),
          one_time_reminder_at: data.one_time_reminder_at,
        };

        setPreferences(loaded);

        if (loaded.one_time_reminder_at) {
          const date = new Date(loaded.one_time_reminder_at);
          const pad = (n: number) => String(n).padStart(2, "0");

          setOnceDate(
            `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
          );
          setOnceTime(`${pad(date.getHours())}:${pad(date.getMinutes())}`);
        }
      }

      setLoading(false);
    }

    loadSettings();

    return () => {
      active = false;
    };
  }, []);

  async function saveChanges(changes: Partial<Preferences>) {
    setSaving(true);
    setMessage("");

    const { data: { user }, error: authError } =
      await supabase.auth.getUser();

    if (authError || !user) {
      setMessage("Your session has expired. Please sign in again.");
      setSaving(false);
      return false;
    }

    const updated = { ...preferences, ...changes };

    const { error } = await supabase
      .from("user_preferences")
      .upsert(
        {
          user_id: user.id,
          ...updated,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

    if (error) {
      console.error("Preference save error:", error.message);
      setMessage("Could not save your preference. Please try again.");
      setSaving(false);
      return false;
    }

    setPreferences(updated);
    setMessage("Your preference has been saved successfully.");
    setSaving(false);
    return true;
  }

  async function sendTestEmail() {
    setTestEmailSending(true);
    setMessage("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "send-reminder-test",
        { body: {} }
      );

      if (error) {
        console.error("Test email error:", error);
        setMessage(`Test email could not be sent: ${error.message}`);
        return;
      }

      if (data?.success) {
        setMessage("Test email request sent. Check your inbox and spam folder.");
      } else {
        setMessage(data?.error ?? "The test email could not be sent. Please try again.");
      }
    } catch (error) {
      console.error("Test email request failed:", error);
      setMessage("Unable to send the test email. Please try again.");
    } finally {
      setTestEmailSending(false);
    }
  }

  async function saveOneTimeReminder(date: string, time: string) {
    if (!date || !time) return;

    const selected = new Date(`${date}T${time}`);

    if (selected.getTime() <= Date.now()) {
      setMessage("Please choose a future date and time.");
      return;
    }

    await saveChanges({
      one_time_reminder_at: selected.toISOString(),
    });
  }

  async function clearOneTimeReminder() {
    const success = await saveChanges({
      one_time_reminder_at: null,
    });

    if (success) {
      setOnceDate("");
      setOnceTime("09:00");
    }
  }

  const initials = email
    ? email.split("@")[0].slice(0, 2).toUpperCase()
    : "U";

  return (
    <div className="page-stack">
      <header className="page-intro">
        <div>
          <div className="eyebrow">YOUR SPACE, YOUR WAY</div>
          <h1>Settings</h1>
          <p>Manage your account and interview practice preferences.</p>
        </div>
      </header>

      {message && (
        <div className="sample-notice" role="status">
          <span className="sample-notice-mark">i</span>
          <span>{message}</span>
        </div>
      )}

      <div className="settings-layout">
        <div className="settings-sections">
          <section className="surface-card settings-card">
            <div className="settings-section-heading">
              <span className="settings-icon"><UserRound size={17} /></span>
              <div>
                <div className="eyebrow">PROFILE</div>
                <h2>Candidate details</h2>
              </div>
            </div>

            <div className="profile-preview">
              <div className="profile-avatar profile-avatar-large">{initials}</div>
              <div>
                <strong>{email ? email.split("@")[0] : "Your account"}</strong>
                <span>Authenticated DevaHire AI account</span>
              </div>
            </div>

            <div className="setting-row">
              <div>
                <strong>Email address</strong>
                <span>{loading ? "Loading..." : email || "Not available"}</span>
              </div>
              <Mail size={16} />
            </div>

            <div className="setting-row">
              <div>
                <strong>Test email delivery</strong>
                <span>Send a test reminder to your signed-in email address.</span>
              </div>
              <button
                type="button"
                className="button button-gold"
                disabled={loading || !email || testEmailSending}
                onClick={sendTestEmail}
              >
                {testEmailSending ? "Sending..." : "Send test email"}
              </button>
            </div>

            <p className="subtle-note">
              To switch accounts, log out from your profile menu and sign in
              with another email address.
            </p>
          </section>

          <section className="surface-card settings-card">
            <div className="settings-section-heading">
              <span className="settings-icon"><Bell size={17} /></span>
              <div>
                <div className="eyebrow">PREFERENCES</div>
                <h2>Weekly practice reminders</h2>
              </div>
            </div>

            {loading ? (
              <p>Loading your preferences...</p>
            ) : (
              <>
                <SettingToggle
                  label="Weekly practice reminder"
                  description="Receive a reminder for your interview preparation."
                  checked={preferences.weekly_reminder}
                  disabled={saving}
                  onChange={(value) =>
                    saveChanges({ weekly_reminder: value })
                  }
                />

                <div className="setting-row">
                  <div>
                    <strong>Choose reminder day</strong>
                    <span>Change this whenever you want.</span>
                  </div>
                  <select
                    value={preferences.weekly_reminder_day}
                    disabled={saving}
                    onChange={(e) =>
                      saveChanges({ weekly_reminder_day: e.target.value })
                    }
                  >
                    {days.map((day) => (
                      <option key={day} value={day}>{day}</option>
                    ))}
                  </select>
                </div>

                <div className="setting-row">
                  <div>
                    <strong>Reminder time</strong>
                    <span>Indian Standard Time (IST).</span>
                  </div>
                  <input
                    type="time"
                    value={preferences.weekly_reminder_time}
                    disabled={saving}
                    onChange={(e) =>
                      saveChanges({ weekly_reminder_time: e.target.value })
                    }
                  />
                </div>
              </>
            )}

            <div className="local-state-note">
              <Check size={14} />
              {saving ? "Saving..." : "Your preferences are stored in Supabase."}
            </div>
          </section>

          <section className="surface-card settings-card">
            <div className="settings-section-heading">
              <span className="settings-icon"><Bell size={17} /></span>
              <div>
                <div className="eyebrow">ONE-TIME REMINDER</div>
                <h2>Remind me once</h2>
              </div>
            </div>

            <p className="subtle-note">
              Schedule a separate reminder for a specific date and time.
            </p>

            <div className="setting-row">
              <div>
                <strong>Choose date</strong>
                <span>Select a future date.</span>
              </div>
              <input
                type="date"
                min={new Date().toLocaleDateString("en-CA")}
                value={onceDate}
                disabled={loading || saving}
                onChange={(e) => setOnceDate(e.target.value)}
              />
            </div>

            <div className="setting-row">
              <div>
                <strong>Choose time</strong>
                <span>Indian Standard Time (IST).</span>
              </div>
              <input
                type="time"
                value={onceTime}
                disabled={loading || saving}
                onChange={(e) => setOnceTime(e.target.value)}
              />
            </div>

            <div className="setting-row">
              <button
                type="button"
                className="button button-gold"
                disabled={loading || saving || !onceDate || !onceTime}
                onClick={() => saveOneTimeReminder(onceDate, onceTime)}
              >
                Save one-time reminder
              </button>

              {preferences.one_time_reminder_at && (
                <button
                  type="button"
                  className="button button-muted"
                  disabled={saving}
                  onClick={clearOneTimeReminder}
                >
                  Clear reminder
                </button>
              )}
            </div>

            {preferences.one_time_reminder_at && (
              <p className="local-state-note">
                <Check size={14} />
                Scheduled preference:{" "}
                {new Date(preferences.one_time_reminder_at).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })} IST
              </p>
            )}
          </section>

          <section className="surface-card settings-card">
            <div className="settings-section-heading">
              <span className="settings-icon"><ShieldCheck size={17} /></span>
              <div>
                <div className="eyebrow">PREFERENCES</div>
                <h2>Interview preparation tips</h2>
              </div>
            </div>

            <SettingToggle
              label="Interview preparation tips"
              description="Save your preference for receiving interview preparation tips."
              checked={preferences.interview_tips}
              disabled={loading || saving}
              onChange={(value) => saveChanges({ interview_tips: value })}
            />
          </section>

          <section className="surface-card settings-card">
            <div className="settings-section-heading">
              <span className="settings-icon"><ShieldCheck size={17} /></span>
              <div>
                <div className="eyebrow">PRIVACY &amp; SECURITY</div>
                <h2>Your data and permissions</h2>
              </div>
            </div>

            <div className="setting-row">
              <div>
                <strong>Resume storage</strong>
                <span>Your uploaded resumes are stored in your private Supabase storage bucket.</span>
              </div>
              <LockKeyhole size={16} />
            </div>

            <div className="setting-row">
              <div>
                <strong>Interview records</strong>
                <span>Your sessions, answers and evaluations are associated with your account.</span>
              </div>
              <LockKeyhole size={16} />
            </div>

            <div className="setting-row">
              <div>
                <strong>Camera and microphone</strong>
                <span>Browser permissions are requested when interview features need them.</span>
              </div>
              <LockKeyhole size={16} />
            </div>
          </section>
        </div>

        <aside className="settings-help surface-card">
          <span className="summary-icon"><CircleHelp size={17} /></span>
          <div className="eyebrow">NEED A HAND?</div>
          <h2>Your practice, your progress.</h2>
          <p>Your reminders will use your currently signed-in account email.</p>
          <Link className="text-link" to="/history">
            View interview history <ChevronRight size={14} />
          </Link>
        </aside>
      </div>
    </div>
  );
}

function SettingToggle({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="setting-row">
      <div>
        <strong>{label}</strong>
        <span>{description}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className={checked ? "toggle-switch toggle-switch-on" : "toggle-switch"}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}
