
import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { LiveAvatarView } from "@talkingavatar/sdk/live";
import { supabase } from "../supabase";

export const Route = createFileRoute("/avatar-test")({
  component: AvatarTestPage,
});

function AvatarTestPage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<LiveAvatarView | null>(null);

  const [status, setStatus] = useState("Not connected");
  const [error, setError] = useState("");
  const [speaking, setSpeaking] = useState(false);

  function connectAvatar() {
    if (!containerRef.current || viewRef.current) return;

    setError("");

    const view = new LiveAvatarView({
      container: containerRef.current,
      endpoint: "http://localhost:8081/avatar",
      onStatus: (nextStatus) => {
        setStatus(nextStatus);
      },
      onError: (err) => {
        setError(err.message);
      },
    });

    viewRef.current = view;
    view.connect();
  }

  function unmuteAvatar() {
    viewRef.current?.unmute();
  }

  async function speakTest() {
    if (status !== "live") {
      setError("Connect Deva before testing the voice.");
      return;
    }

    if (speaking) return;

    setSpeaking(true);
    setError("");

    try {
      const { data, error: functionError } =
        await supabase.functions.invoke("speak-question-avatar", {
          body: {
            text: "Hello! Welcome to DevaHire. I am Deva, your AI interviewer. It is nice to meet you. Let's begin your interview.",
          },
        });

      if (functionError) {
        throw functionError;
      }

      if (!data?.audioBase64) {
        throw new Error("No audio received from Sarvam.");
      }

      const audioResponse = await fetch("http://localhost:8081/audio", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          audioBase64: data.audioBase64,
          sampleRate: data.sampleRate,
        }),
      });

      if (!audioResponse.ok) {
        const details = await audioResponse.text();
        throw new Error(`Avatar audio failed: ${details}`);
      }

      setError("Audio sent to Deva successfully.");
    } catch (err) {
      console.error("Deva voice test failed:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Voice test failed.",
      );
    } finally {
      setSpeaking(false);
    }
  }

  function disconnectAvatar() {
    viewRef.current?.disconnect();
    viewRef.current = null;
    setStatus("Disconnected");
  }

  useEffect(() => {
    return () => {
      viewRef.current?.disconnect();
      viewRef.current = null;
    };
  }, []);

  return (
    <main
      style={{
        maxWidth: "900px",
        margin: "40px auto",
        padding: "24px",
        fontFamily: "Arial, sans-serif",
      }}
    >
      <h1>DevaHire AI - Avatar Test</h1>

      <h2>Meet Deva</h2>
      <p>Your AI interviewer</p>

      <div
        ref={containerRef}
        style={{
          width: "100%",
          aspectRatio: "16 / 9",
          background: "#111827",
          borderRadius: "16px",
          overflow: "hidden",
        }}
      />

      <p>Status: {status}</p>

      {error && (
        <p
          style={{
            color: error.includes("successfully")
              ? "green"
              : "red",
          }}
        >
          {error}
        </p>
      )}

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "12px",
          marginTop: "20px",
        }}
      >
        <button onClick={connectAvatar}>
          Connect to Deva
        </button>

        <button onClick={unmuteAvatar}>
          Unmute
        </button>

        <button
          onClick={speakTest}
          disabled={speaking || status !== "live"}
        >
          {speaking ? "Generating voice..." : "Speak Test"}
        </button>

        <button onClick={disconnectAvatar}>
          Disconnect
        </button>
      </div>
    </main>
  );
}
