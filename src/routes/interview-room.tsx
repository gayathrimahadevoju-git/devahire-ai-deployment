import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  CircleHelp,
  FileText,
  Mic,
  MicOff,
  Sparkles,
  Volume2,
  Loader2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { supabase } from "../supabase";
import { LiveAvatarView } from "@talkingavatar/sdk/live";

type InterviewQuestion = {
  id: string;
  question_text: string;
  question_order: number;
  category: string | null;
};

export const Route = createFileRoute("/interview-room")({
  validateSearch: z.object({
    sessionId: z.string().optional(),
    role: z.string().optional(),
    level: z.string().optional(),
    difficulty: z.string().optional(),
    duration: z.string().optional(),
  }),
  head: () => ({
    meta: [
      { title: "AI Interview Room | DevaHire AI" },
      {
        name: "description",
        content: "Your personalised AI interview room.",
      },
    ],
  }),
  component: InterviewRoomPage,
});

function InterviewRoomPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<InterviewQuestion | null>(null);
  const [isIntroductionTurn, setIsIntroductionTurn] = useState(true);
  const [turnSubmitting, setTurnSubmitting] = useState(false);
  const [interviewComplete, setInterviewComplete] = useState(false);
  const [evaluationStatus, setEvaluationStatus] = useState<
    "idle" | "generating" | "error"
  >("idle");
  const [evaluationError, setEvaluationError] = useState("");
  const [loadingQuestions, setLoadingQuestions] = useState(true);
  const [questionError, setQuestionError] = useState("");
  const [voiceStatus, setVoiceStatus] = useState<
    "idle" | "generating" | "speaking" | "ready" | "error"
  >("idle");
  const [voiceError, setVoiceError] = useState("");
  const [greetingStatus, setGreetingStatus] = useState<"waiting" | "speaking" | "done" | "blocked" | "error">("waiting");
  const greetingStartedRef = useRef(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState("");
  const micStreamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const avatarContainerRef = useRef<HTMLDivElement | null>(null);
  const avatarViewRef = useRef<LiveAvatarView | null>(null);
  const [avatarStatus, setAvatarStatus] = useState("Not connected");
  const [avatarError, setAvatarError] = useState("");
  const [avatarStarting, setAvatarStarting] = useState(false);
  const [avatarSessionId, setAvatarSessionId] = useState<string | null>(null);
  const avatarSessionIdRef = useRef<string | null>(null);
  const answerSilenceTimerRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const [transcript, setTranscript] = useState("");
  const [partialTranscript, setPartialTranscript] = useState("");
  const [transcriptionStatus, setTranscriptionStatus] = useState<
    "inactive" | "connecting" | "listening" | "error"
  >("inactive");

  async function connectDevaAvatar() {
    if (!avatarContainerRef.current || avatarViewRef.current || avatarStarting) return;

    setAvatarError("");
    setAvatarStarting(true);

    let newSessionId: string | null = null;

    try {
      // A paid avatar session is created only after the candidate clicks Start Interview.
      const startResponse = await fetch("http://localhost:8081/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const startData = await startResponse.json();

      if (!startResponse.ok || !startData?.sessionId) {
        throw new Error(startData?.error || "Could not start Deva's avatar session.");
      }

      newSessionId = String(startData.sessionId);
      avatarSessionIdRef.current = newSessionId;
      setAvatarSessionId(newSessionId);

      const view = new LiveAvatarView({
        container: avatarContainerRef.current,
        endpoint: async (viewBody) => {
          const response = await fetch("http://localhost:8081/avatar", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...viewBody,
              sessionId: newSessionId,
            }),
          });

          const result = await response.json();
          if (!response.ok) {
            throw new Error(result?.error || "Could not connect to Deva's avatar.");
          }
          return result;
        },
        onStatus: (nextStatus) => {
          setAvatarStatus(nextStatus);
        },
        onError: (error) => {
          const message = error?.message || "Deva could not connect. Please try again.";
          console.error("Deva live avatar connection error:", error);
          setAvatarError(message);
          setAvatarStatus("error");

          // Release the failed SDK view and close its paid server session so
          // the candidate can safely retry with the Start Interview button.
          avatarViewRef.current?.disconnect();
          avatarViewRef.current = null;
          const failedSessionId = avatarSessionIdRef.current;
          avatarSessionIdRef.current = null;
          setAvatarSessionId(null);
          if (failedSessionId) {
            void fetch("http://localhost:8081/end", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sessionId: failedSessionId }),
            }).catch((closeError) => {
              console.error("Could not close failed Deva session:", closeError);
            });
          }
        },
      });

      avatarViewRef.current = view;
      view.connect();
    } catch (error) {
      console.error("Deva avatar startup error:", error);

      if (newSessionId) {
        try {
          await fetch("http://localhost:8081/end", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: newSessionId }),
          });
        } catch (closeError) {
          console.error("Could not close failed avatar startup:", closeError);
        }
      }

      avatarSessionIdRef.current = null;
      setAvatarSessionId(null);
      setAvatarStatus("Not connected");
      setAvatarError(
        error instanceof Error ? error.message : "Unable to start Deva's avatar.",
      );
    } finally {
      setAvatarStarting(false);
    }
  }

  function unmuteDevaAvatar() {
    avatarViewRef.current?.unmute();
  }

  async function endDevaSession() {
    const sessionId = avatarSessionIdRef.current;

    avatarViewRef.current?.disconnect();
    avatarViewRef.current = null;
    avatarSessionIdRef.current = null;
    setAvatarSessionId(null);
    setAvatarStatus("Disconnected");

    if (!sessionId) return;

    try {
      const response = await fetch("http://localhost:8081/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result?.error || "Could not close Deva's avatar session.");
      }
    } catch (error) {
      console.error("Deva session cleanup error:", error);
      setAvatarError(
        error instanceof Error
          ? error.message
          : "Deva's session could not be closed. The server inactivity timeout remains active.",
      );
    }
  }

  async function exitInterviewRoom(destination: "/" | "/start-interview") {
    stopTranscription();
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraActive(false);
    await endDevaSession();
    await navigate({ to: destination });
  }

  async function speakThroughLiveAvatar(spokenText: string) {
    const { data, error } = await supabase.functions.invoke(
      "speak-question-avatar",
      { body: { text: spokenText } },
    );

    if (error) throw error;
    if (!data?.audioBase64) {
      throw new Error("Deva's avatar audio was not returned.");
    }

    const audioResponse = await fetch("http://localhost:8081/audio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audioBase64: data.audioBase64,
        sampleRate: data.sampleRate ?? 24000,
        sessionId: avatarSessionIdRef.current,
      }),
    });

    if (!audioResponse.ok) {
      throw new Error("Could not send Deva's voice to the live avatar.");
    }

    // Wait for the PCM audio duration before allowing the next interview turn.
    const binaryLength = atob(data.audioBase64).length;
    const sampleRate = Number(data.sampleRate) || 24000;
    const durationMs = Math.max(250, (binaryLength / 2 / sampleRate) * 1000);
    setVoiceStatus("speaking");
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, durationMs);
    });
    setVoiceStatus("ready");
  }

  async function playGreeting() {
    // The greeting must wait until the live avatar is connected and unmuted.
    // Never fall back to the old MP3 player, because that plays without lip sync.
    if (avatarStatus !== "live") {
      setVoiceError("Connect and unmute Deva before starting the greeting.");
      return;
    }

    setVoiceError("");
    setGreetingStatus("speaking");
    setVoiceStatus("generating");

    try {
      const greeting =
        "Hello! Welcome to DevaHire. I'm Deva, and I'll be conducting your interview today. Take your time and answer comfortably. To begin, could you please introduce yourself?";

      await speakThroughLiveAvatar(greeting);
      setGreetingStatus("done");
    } catch (error) {
      console.error("Deva greeting error:", error);
      setGreetingStatus("error");
      setVoiceStatus("error");
      setVoiceError(
        error instanceof Error
          ? error.message
          : "Unable to play Deva's greeting through the live avatar.",
      );
    }
  }

  async function playQuestion() {
    if (currentQuestion) await speakDeva(currentQuestion.question_text);
  }


  async function speakDeva(text: string) {
    const spokenText = text.trim();
    if (!spokenText) return;

    setVoiceError("");

    // All interviewer speech must use the live avatar to keep voice and lip
    // movement synchronized. Do not play the legacy audio as a fallback.
    if (avatarStatus !== "live") {
      setVoiceStatus("error");
      setVoiceError("Deva's live avatar is not connected. Connect and unmute Deva to hear the interviewer.");
      return;
    }

    setVoiceStatus("generating");
    try {
      await speakThroughLiveAvatar(spokenText);
    } catch (error) {
      console.error("Deva speech error:", error);
      setVoiceStatus("error");
      setVoiceError(
        error instanceof Error
          ? error.message
          : "Unable to play Deva's response through the live avatar.",
      );
    }
  }

  async function generateEvaluationAndOpenReport() {
    if (!search.sessionId || evaluationStatus === "generating") return;

    setEvaluationStatus("generating");
    setEvaluationError("");
    setMicError("");

    try {
      const { data, error } = await supabase.functions.invoke("evaluate-interview", {
        body: { sessionId: search.sessionId },
      });

      if (error) throw error;
      if (!data?.ok) {
        throw new Error(data?.error || "Deva could not generate your evaluation.");
      }

      await navigate({
        to: "/report",
        search: { sessionId: search.sessionId },
      });
    } catch (error) {
      console.error("Interview evaluation error:", error);
      setEvaluationStatus("error");
      setEvaluationError(
        error instanceof Error
          ? error.message
          : "Could not generate your interview report. Please try again.",
      );
    }
  }

  async function submitCandidateTurn() {
    const candidateText = [transcript, partialTranscript].filter(Boolean).join(" ").trim();
    if (!search.sessionId || !candidateText || turnSubmitting || interviewComplete) return;

    setTurnSubmitting(true);
    setMicError("");
    setTranscript(candidateText);
    setPartialTranscript("");
    stopTranscription();

    try {
      const requestBody: {
        sessionId: string;
        transcript: string;
        turnType?: "introduction";
        currentQuestionId?: string;
        difficulty: string;
      } = {
        sessionId: search.sessionId,
        transcript: candidateText,
        difficulty: search.difficulty ?? "Medium",
      };

      if (isIntroductionTurn) {
        requestBody.turnType = "introduction";
      } else if (currentQuestion?.id) {
        requestBody.currentQuestionId = currentQuestion.id;
      } else {
        throw new Error("The current interview question is missing.");
      }

      const { data, error } = await supabase.functions.invoke("interview-turn", {
        body: requestBody,
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || "Deva could not process your answer.");

      setTranscript("");
      setPartialTranscript("");

      if (data.decision === "complete" || !data.nextQuestion) {
        setInterviewComplete(true);

        await speakDeva(
          data.spokenResponse || "Thank you. Your interview is complete."
        );

        await endDevaSession();
        await generateEvaluationAndOpenReport();
        return;
      }

      const next = data.nextQuestion as InterviewQuestion;
      setCurrentQuestion(next);
      setQuestions((existing) =>
        existing.some((question) => question.id === next.id)
          ? existing
          : [...existing, next].sort((a, b) => a.question_order - b.question_order),
      );
      setIsIntroductionTurn(false);
      await speakDeva(data.spokenResponse || next.question_text);
    } catch (error) {
      console.error("Interview turn error:", error);
      setMicError(error instanceof Error ? error.message : "Unable to submit your answer.");
    } finally {
      setTurnSubmitting(false);
    }
  }

  function stopTranscription() {
    if (answerSilenceTimerRef.current !== null) {
      window.clearTimeout(answerSilenceTimerRef.current);
      answerSilenceTimerRef.current = null;
    }
    processorRef.current?.disconnect();
    sourceRef.current?.disconnect();
    processorRef.current = null;
    sourceRef.current = null;

    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      void audioContextRef.current.close();
    }
    audioContextRef.current = null;

    micStreamRef.current?.getTracks().forEach((track) => track.stop());
    micStreamRef.current = null;

    if (socketRef.current) {
      if (socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ event: "end" }));
      }
      socketRef.current.close();
      socketRef.current = null;
    }

    setMicActive(false);
    setTranscriptionStatus("inactive");
    setPartialTranscript("");
  }

  function floatTo16BitBase64(samples: Float32Array) {
    const pcm = new Int16Array(samples.length);
    for (let i = 0; i < samples.length; i += 1) {
      const sample = Math.max(-1, Math.min(1, samples[i]));
      pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    }

    const bytes = new Uint8Array(pcm.buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  }

  function resampleTo16k(input: Float32Array, inputRate: number) {
    if (inputRate === 16000) return input;

    const ratio = inputRate / 16000;
    const outputLength = Math.floor(input.length / ratio);
    const output = new Float32Array(outputLength);

    for (let i = 0; i < outputLength; i += 1) {
      const start = Math.floor(i * ratio);
      const end = Math.min(Math.floor((i + 1) * ratio), input.length);
      let total = 0;
      for (let j = start; j < end; j += 1) total += input[j];
      output[i] = total / Math.max(1, end - start);
    }
    return output;
  }

  async function startTranscription() {
    setMicError("");
    setTranscriptionStatus("connecting");

    let stream: MediaStream | null = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone access requires localhost or HTTPS.");
      }

      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();
      if (sessionError) throw sessionError;

      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        throw new Error("Your login session is missing. Please sign in again.");
      }

      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
      if (!supabaseUrl) {
        throw new Error("VITE_SUPABASE_URL is missing from .env.local.");
      }

      const wsUrl = `${supabaseUrl.replace(/^https:/, "wss:").replace(/^http:/, "ws:")}/functions/v1/realtime-transcription`;
      const socket = new WebSocket(wsUrl, [
        "deva-transcription",
        `jwt-${accessToken}`,
      ]);
      socketRef.current = socket;

      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => {
          reject(new Error("Timed out connecting to the transcription service."));
        }, 15000);

        socket.onmessage = (event) => {
          let payload: {
            event?: string;
            text?: string;
            message?: string;
            is_fatal?: boolean;
          };

          try {
            payload = JSON.parse(String(event.data));
          } catch {
            return;
          }

          if (payload.event === "relay.connected") {
            window.clearTimeout(timeout);
            resolve();
          } else if (payload.event === "transcript.partial") {
            setPartialTranscript(payload.text ?? "");
          } else if (payload.event === "transcript.final") {
            const finalText = payload.text?.trim();
            if (finalText) {
              setTranscript((current) =>
                current ? `${current} ${finalText}` : finalText,
              );
            }
            setPartialTranscript("");
          } else if (payload.event === "error") {
            const message = payload.message || "Transcription connection error.";
            if (payload.is_fatal) {
              window.clearTimeout(timeout);
              reject(new Error(message));
            } else {
              setMicError(message);
            }
          } else if (payload.event === "relay.reconnect_required") {
            setMicError("Transcription connection needs to reconnect. Please stop and start the microphone.");
            stopTranscription();
          }
        };

        socket.onerror = () => {
          window.clearTimeout(timeout);
          reject(new Error("Could not connect to the transcription relay."));
        };

        socket.onclose = (event) => {
          window.clearTimeout(timeout);
          if (!socketRef.current || socketRef.current !== socket) return;
          if (transcriptionStatus === "connecting") {
            reject(new Error(`Transcription connection closed (${event.code}). ${event.reason}`));
          }
        };
      });

      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;

      const AudioContextClass = window.AudioContext;
      if (!AudioContextClass) {
        throw new Error("This browser does not support Web Audio capture.");
      }

      const audioContext = new AudioContextClass();
      audioContextRef.current = audioContext;
      await audioContext.resume();

      const source = audioContext.createMediaStreamSource(stream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      const silentGain = audioContext.createGain();
      silentGain.gain.value = 0;

      sourceRef.current = source;
      processorRef.current = processor;

      processor.onaudioprocess = (event) => {
        if (socket.readyState !== WebSocket.OPEN) return;
        const input = event.inputBuffer.getChannelData(0);
        const resampled = resampleTo16k(input, audioContext.sampleRate);
        if (resampled.length === 0) return;

        socket.send(JSON.stringify({
          event: "audio_input",
          audio: floatTo16BitBase64(resampled),
        }));
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioContext.destination);

      setMicActive(true);
      setTranscriptionStatus("listening");
    } catch (error) {
      console.error("Realtime transcription startup error:", error);
      stream?.getTracks().forEach((track) => track.stop());
      stopTranscription();
      setTranscriptionStatus("error");
      setMicError(
        error instanceof Error
          ? error.message
          : "Unable to start live transcription.",
      );
    }
  }

  async function toggleMicrophone() {
    if (micActive || transcriptionStatus === "connecting") {
      stopTranscription();
      return;
    }
    await startTranscription();
  }

  async function toggleCamera() {
    setCameraError("");

    if (cameraActive) {
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
      if (cameraVideoRef.current) cameraVideoRef.current.srcObject = null;
      setCameraActive(false);
      return;
    }

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access requires localhost or HTTPS.");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });

      cameraStreamRef.current = stream;
      setCameraActive(true);
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        await cameraVideoRef.current.play().catch(() => undefined);
      }
    } catch (error) {
      console.error("Camera startup error:", error);
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
      setCameraActive(false);
      setCameraError(
        error instanceof Error
          ? error.message
          : "Unable to access your camera. Check browser permissions.",
      );
    }
  }

  useEffect(() => {
    if (cameraActive && cameraVideoRef.current && cameraStreamRef.current) {
      cameraVideoRef.current.srcObject = cameraStreamRef.current;
      void cameraVideoRef.current.play().catch(() => undefined);
    }
  }, [cameraActive]);

  // Detect the end of an answer without treating every thinking pause as completion.
  useEffect(() => {
    if (
      transcriptionStatus !== "listening" ||
      turnSubmitting ||
      interviewComplete ||
      voiceStatus === "speaking" ||
      voiceStatus === "generating"
    ) {
      return;
    }

    const spokenText = [transcript, partialTranscript].filter(Boolean).join(" ").trim();
    if (!spokenText) return;

    if (answerSilenceTimerRef.current !== null) {
      window.clearTimeout(answerSilenceTimerRef.current);
      answerSilenceTimerRef.current = null;
    }

    // Explicit "still thinking" phrases keep the microphone open.
    const stillThinking =
      /(?:i'?m still thinking|let me think|one moment|give me a second|just a moment)\s*[.!…]*$/i.test(
        spokenText,
      );
    if (stillThinking) return;

    // Clear finish phrases can submit immediately.
    const explicitlyFinished =
      /(?:i'?m done|that'?s all|that is all|i have finished|i'?m finished|you can proceed|next question)\s*[.!…]*$/i.test(
        spokenText,
      );

    const looksIncomplete =
      /(?:,|\b(?:and|but|because|so|to|with|for|or|the|a|an|that|which|who|if|when))\s*$/i.test(
        spokenText,
      );

    const delayMs = explicitlyFinished ? 0 : looksIncomplete ? 12000 : 7000;

    answerSilenceTimerRef.current = window.setTimeout(() => {
      answerSilenceTimerRef.current = null;
      void submitCandidateTurn();
    }, delayMs);

    return () => {
      if (answerSilenceTimerRef.current !== null) {
        window.clearTimeout(answerSilenceTimerRef.current);
        answerSilenceTimerRef.current = null;
      }
    };
  }, [
    transcript,
    partialTranscript,
    transcriptionStatus,
    turnSubmitting,
    interviewComplete,
    voiceStatus,
  ]);

  useEffect(() => {
    return () => {
      if (answerSilenceTimerRef.current !== null) {
        window.clearTimeout(answerSilenceTimerRef.current);
      }
      audioRef.current?.pause();
      avatarViewRef.current?.disconnect();
      avatarViewRef.current = null;
      micStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      processorRef.current?.disconnect();
      sourceRef.current?.disconnect();
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        void audioContextRef.current.close();
      }
      if (socketRef.current && socketRef.current.readyState < WebSocket.CLOSING) {
        socketRef.current.close();
      }

      const sessionId = avatarSessionIdRef.current;
      if (sessionId && navigator.sendBeacon) {
        const payload = new Blob(
          [JSON.stringify({ sessionId })],
          { type: "text/plain;charset=UTF-8" },
        );
        navigator.sendBeacon("http://localhost:8081/end", payload);
        avatarSessionIdRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let isCurrent = true;

    async function loadQuestions() {
      if (!search.sessionId) {
        setQuestionError(
          "No interview session was provided. Please start a new interview."
        );
        setLoadingQuestions(false);
        return;
      }

      setLoadingQuestions(true);
      setQuestionError("");

      const { data, error } = await supabase
        .from("interview_questions")
        .select("id, question_text, question_order, category")
        .eq("session_id", search.sessionId)
        .order("question_order", { ascending: true });

      if (!isCurrent) return;

      if (error) {
        console.error("Question loading error:", error);
        setQuestionError(error.message);
      } else {
        setQuestions(data ?? []);
      }

      setLoadingQuestions(false);
    }

    void loadQuestions();

    return () => {
      isCurrent = false;
    };
  }, [search.sessionId]);

  const firstQuestion = questions[0];
  const roomReady =
    !loadingQuestions && !questionError && questions.length > 0;

  useEffect(() => {
    // Wait for the user to connect and unmute the avatar before greeting.
    if (!roomReady || avatarStatus !== "live" || greetingStartedRef.current) return;
    greetingStartedRef.current = true;
    void playGreeting();
  }, [roomReady, avatarStatus]);

  return (
    <main className="room-page">
      <header className="room-topbar">
        <Link
          to="/start-interview"
          className="room-back"
          onClick={(event) => {
            event.preventDefault();
            void exitInterviewRoom("/start-interview");
          }}
        >
          <ArrowLeft size={16} /> Back to setup
        </Link>

        <div className="room-brand">
          <span className="brand-mark">AI</span>
          <span>
            DevaHire AI <small>INTERVIEW ROOM</small>
          </span>
        </div>

        <span className="room-status">
          <span />
          {loadingQuestions
            ? "LOADING"
            : questionError
              ? "ERROR"
              : roomReady
                ? "READY"
                : "NO QUESTIONS"}
        </span>
      </header>

      <div className="room-content">
        <section className="room-main-column">
          <div className="room-session-heading">
            <div>
              <div className="eyebrow">INTERVIEW SESSION</div>
              <h1>{search.role ?? "Python Developer"}</h1>
              <p>
                {search.level ?? "Fresher"} <span>·</span>{" "}
                {search.difficulty ?? "Medium"} <span>·</span>{" "}
                {search.duration ?? "30 min"}
              </p>
            </div>
            <span className="sample-tag sample-tag-soft">
              {roomReady ? "READY TO BEGIN" : "PREPARING"}
            </span>
          </div>

          <section className="question-panel">
            <div className="question-panel-top">
              <div>
                <div className="eyebrow">INTERVIEWER PROMPT</div>
                <span className="subtle-note">
                  {roomReady
                    ? `Question 1 of ${questions.length}`
                    : "Preparing your first question"}
                </span>
              </div>
              <CircleHelp size={18} aria-hidden="true" />
            </div>

            <div className="question-placeholder">
              <div className="question-mark">
                <Sparkles size={20} />
              </div>

              {loadingQuestions ? (
                <>
                  <h2>Loading your interview questions...</h2>
                  <p>Please wait while we prepare your interview.</p>
                </>
              ) : questionError ? (
                <>
                  <h2>Unable to load your questions</h2>
                  <p>{questionError}</p>
                </>
              ) : firstQuestion ? (
                <>
                  <span className="eyebrow">MEET YOUR INTERVIEWER</span>
                  <h2>
                    {greetingStatus === "done"
                      ? "Please introduce yourself."
                      : "Deva is welcoming you to the interview."}
                  </h2>
                  <p>
                    {greetingStatus === "done"
                      ? "When you're ready, turn on your microphone and introduce yourself. Your first technical question is prepared."
                      : "Deva will greet you first and invite you to introduce yourself."}
                  </p>
                  {greetingStatus === "blocked" || greetingStatus === "error" ? (
                    <button
                      className="button button-muted"
                      type="button"
                      onClick={() => void playGreeting()}
                      disabled={voiceStatus === "generating"}
                    >
                      {voiceStatus === "generating" ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          Preparing Deva...
                        </>
                      ) : (
                        <>
                          <Volume2 size={16} />
                          Let Deva greet me
                        </>
                      )}
                    </button>
                  ) : greetingStatus === "speaking" ? (
                    <p aria-live="polite">Deva is speaking...</p>
                  ) : null}
                  {greetingStatus === "done" && !currentQuestion ? (
                    <>
                      {avatarStatus === "live" ? (
                        <button
                          className="button button-muted"
                          type="button"
                          onClick={() => void playGreeting()}
                          disabled={voiceStatus === "generating" || voiceStatus === "speaking"}
                        >
                          <Volume2 size={16} />
                          Replay greeting with live Deva
                        </button>
                      ) : null}
                    </>
                  ) : null}
                  {currentQuestion ? (
                    <>
                      <h2>{currentQuestion.question_text}</h2>
                      <p>{currentQuestion.category ?? "Interview question"} · Turn on your microphone when you're ready to answer.</p>
                      <button
                        className="button button-muted"
                        type="button"
                        onClick={playQuestion}
                        disabled={voiceStatus === "generating" || voiceStatus === "speaking"}
                      >
                        <Volume2 size={16} />
                        Replay question
                      </button>
                    </>
                  ) : null}
                  {voiceError ? <p role="alert">{voiceError}</p> : null}
                </>
              ) : (
                <>
                  <h2>No questions found</h2>
                  <p>Please return to setup and start a new interview.</p>
                </>
              )}
            </div>

            <div className="subtitle-box">
              <span>SUBTITLES</span>
              <p>
                {currentQuestion
                  ? currentQuestion.question_text
                  : greetingStatus === "done"
                    ? "Please introduce yourself."
                    : greetingStatus === "speaking"
                      ? "Deva is speaking. Please listen."
                      : greetingStatus === "error" || greetingStatus === "blocked"
                        ? "Deva's greeting needs to be started again."
                        : "Waiting for Deva's greeting."}
              </p>
            </div>
          </section>

          <section className="transcript-panel">
            <div className="transcript-heading">
              <div>
                <div className="eyebrow">LIVE TRANSCRIPT</div>
                <h2>Candidate response</h2>
              </div>
              <span className="inactive-pill">
                <span />
                {transcriptionStatus === "listening"
                  ? "Listening"
                  : transcriptionStatus === "connecting"
                    ? "Connecting"
                    : transcriptionStatus === "error"
                      ? "Connection error"
                      : "Inactive"}
              </span>
            </div>

            <div className="transcript-empty" aria-live="polite">
              {transcript || partialTranscript ? (
                <div>
                  {transcript ? <p>{transcript}</p> : null}
                  {partialTranscript ? (
                    <p style={{ opacity: 0.65 }}>{partialTranscript}</p>
                  ) : null}
                </div>
              ) : (
                <>
                  <FileText size={17} />
                  <span>
                    {transcriptionStatus === "listening"
                      ? "Listening... start speaking to see your words here."
                      : "Turn on your microphone to begin live transcription."}
                  </span>
                </>
              )}
            </div>
          </section>
          <div className="room-turn-actions">
            {interviewComplete && evaluationStatus === "error" ? (
              <button
                className="button button-primary"
                type="button"
                onClick={() => void generateEvaluationAndOpenReport()}
                disabled={evaluationStatus === "generating"}
              >
                Retry evaluation
              </button>
            ) : (
              <button
                className="button button-primary"
                type="button"
                onClick={() => void submitCandidateTurn()}
                disabled={
                  turnSubmitting ||
                  interviewComplete ||
                  !(transcript.trim() || partialTranscript.trim()) ||
                  transcriptionStatus === "connecting"
                }
              >
                {turnSubmitting
                  ? "Deva is thinking..."
                  : interviewComplete
                    ? evaluationStatus === "generating"
                      ? "Generating your report..."
                      : "Interview completed"
                    : isIntroductionTurn
                      ? "Finish my introduction"
                      : "Finish my answer"}
              </button>
            )}
            {evaluationError ? (
              <span role="alert">{evaluationError}</span>
            ) : turnSubmitting ? (
              <span aria-live="polite">Deva is reviewing your response...</span>
            ) : evaluationStatus === "generating" ? (
              <span aria-live="polite">Deva is preparing your evaluation...</span>
            ) : transcriptionStatus === "listening" ? (
              <span aria-live="polite">
                Deva waits through short pauses and submits after you finish speaking. You can also finish manually.
              </span>
            ) : null}
          </div>
        </section>

        <aside className="room-side-column">
          <section className="video-preview-card">
            <div className="video-preview-label">
              <span>AI INTERVIEWER</span>
              <span className="inactive-pill">
                <span />
                {voiceStatus === "speaking"
                  ? "Speaking"
                  : voiceStatus === "generating"
                    ? "Preparing voice"
                    : voiceStatus === "error"
                      ? "Voice error"
                      : audioUrl
                        ? "Voice ready"
                        : "Voice ready to start"}
              </span>
            </div>

            <div className="interviewer-avatar-controls">
              {avatarStarting ? (
                <button className="button button-gold" type="button" disabled>
                  <Loader2 size={15} className="animate-spin" />
                  Starting Deva...
                </button>
              ) : avatarStatus.toLowerCase() === "muted" ? (
                <button
                  className="button button-gold"
                  type="button"
                  onClick={unmuteDevaAvatar}
                >
                  Unmute Deva
                </button>
              ) : ["live", "speaking"].includes(avatarStatus.toLowerCase()) ? null : avatarSessionId ? (
                <button className="button button-muted" type="button" disabled>
                  <Loader2 size={14} className="animate-spin" />
                  Connecting Deva...
                </button>
              ) : (
                <button
                  className="button button-gold"
                  type="button"
                  onClick={() => void connectDevaAvatar()}
                  disabled={!roomReady}
                >
                  {avatarError ? "Retry Deva" : "Start Interview"}
                </button>
              )}
              {avatarError ? <small role="alert">{avatarError}</small> : null}
            </div>

            <div
              ref={avatarContainerRef}
              className="ai-portrait"
              aria-label="Deva live AI interviewer video"
              style={{ position: "relative", overflow: "hidden" }}
            />

            <div className="interviewer-meta">
              <strong>Deva</strong>
              <span>
                {voiceStatus === "speaking"
                  ? "Welcoming you to the interview"
                  : "Ashutosh · Sarvam Bulbul v4 Flash"}
              </span>
            </div>
          </section>




        </aside>
      </div>

      <footer className="room-controls">
        <div className="room-footer-media" aria-label="Interview media controls">
          {cameraActive ? (
            <video
              ref={cameraVideoRef}
              className="room-camera-thumbnail"
              autoPlay
              playsInline
              muted
              aria-label="Your local camera preview"
            />
          ) : null}
          <button
            className={`room-icon-control${micActive ? " is-active" : ""}`}
            type="button"
            onClick={() => void toggleMicrophone()}
            aria-label={micActive ? "Turn microphone off" : "Turn microphone on"}
            aria-pressed={micActive}
            title={micActive ? "Turn microphone off" : "Turn microphone on"}
            disabled={transcriptionStatus === "connecting"}
          >
            {micActive ? <Mic size={17} /> : <MicOff size={17} />}
          </button>
          <button
            className={`room-icon-control${cameraActive ? " is-active" : ""}`}
            type="button"
            onClick={() => void toggleCamera()}
            aria-label={cameraActive ? "Turn camera off" : "Turn camera on"}
            aria-pressed={cameraActive}
            title={cameraActive ? "Turn camera off" : "Turn camera on"}
          >
            {cameraActive ? <Camera size={17} /> : <CameraOff size={17} />}
          </button>
          {(micError || cameraError) ? (
            <span className="room-media-error" role="alert">{micError || cameraError}</span>
          ) : null}
        </div>
        <div className="room-actions">
          <span className="button button-muted" aria-live="polite">
            {turnSubmitting ? "Deva is thinking..." : interviewComplete ? "Interview completed" : "Deva is listening for your answer"}
          </span>
          <Link
            className="button button-outline"
            to="/"
            onClick={(event) => {
              event.preventDefault();
              void exitInterviewRoom("/");
            }}
          >
            Exit room
          </Link>
        </div>
      </footer>

      <div className="room-footnote">
        <CheckCircle2 size={14} /> Your session and questions are stored in
        your DevaHire AI account.
      </div>
    </main>
  );
}
