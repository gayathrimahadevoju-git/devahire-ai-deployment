
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { LiveAvatar } from "@talkingavatar/sdk/server";

const PORT = 8081;
const ALLOWED_ORIGIN = "http://localhost:8080";

const INACTIVITY_LIMIT_MS = 3 * 60 * 1000;
const MAX_SESSION_MS = 20 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 15 * 1000;

const apiKey = process.env.TALKING_AVATAR_API_KEY;

if (!apiKey) {
  console.error("Talking Avatar API key is missing.");
  process.exit(1);
}

let activeSession;
let startingSession;
let closingSession;
let shuttingDown = false;

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  let rawBody = "";

  for await (const chunk of req) {
    rawBody += chunk.toString();

    if (rawBody.length > 15_000_000) {
      throw new Error("REQUEST_TOO_LARGE");
    }
  }

  return rawBody ? JSON.parse(rawBody) : {};
}

async function closeActiveSession(reason = "Interview ended") {
  if (closingSession) {
    return closingSession;
  }

  if (!activeSession) {
    return;
  }

  const session = activeSession;
  activeSession = undefined;

  clearInterval(session.cleanupTimer);

  closingSession = (async () => {
    try {
      console.log(`Closing Deva session: ${reason}`);

      await session.avatar.close();

      console.log("Deva session closed. Avatar billing stopped.");
    } catch (error) {
      console.error("Error closing avatar session:", error.message);
    } finally {
      closingSession = undefined;
    }
  })();

  return closingSession;
}

async function startAvatarSession() {
  if (shuttingDown) {
    throw new Error("SERVER_SHUTTING_DOWN");
  }

  if (activeSession) {
    throw new Error("SESSION_ALREADY_ACTIVE");
  }

  if (startingSession) {
    throw new Error("SESSION_STARTING");
  }

  if (closingSession) {
    await closingSession;
  }

  startingSession = (async () => {
    console.log("Candidate requested Deva. Starting avatar...");

    const avatar = await LiveAvatar.start({
      apiKey,
      avatar: "ava2",
      sampleRate: 24000,
      timeoutMs: 30000,
    });

    const session = {
      id: randomUUID(),
      avatar,
      startedAt: Date.now(),
      lastActivityAt: Date.now(),
      cleanupTimer: undefined,
    };

    activeSession = session;

    avatar.on("close", (code, reason) => {
      console.log(
        `Avatar session closed. Code: ${code}, Reason: ${reason}`,
      );

      if (activeSession?.id === session.id) {
        activeSession = undefined;
        clearInterval(session.cleanupTimer);
      }
    });

    session.cleanupTimer = setInterval(() => {
      if (activeSession?.id !== session.id) {
        clearInterval(session.cleanupTimer);
        return;
      }

      const now = Date.now();
      const inactiveFor = now - session.lastActivityAt;
      const sessionAge = now - session.startedAt;

      if (inactiveFor >= INACTIVITY_LIMIT_MS) {
        void closeActiveSession("3 minutes of inactivity");
      } else if (sessionAge >= MAX_SESSION_MS) {
        void closeActiveSession("20-minute session limit reached");
      }
    }, CLEANUP_INTERVAL_MS);

    console.log("Deva is live.");

    return session;
  })();

  try {
    return await startingSession;
  } finally {
    startingSession = undefined;
  }
}

function getSession(sessionId) {
  if (!sessionId || !activeSession) {
    return undefined;
  }

  if (activeSession.id !== sessionId) {
    return undefined;
  }

  activeSession.lastActivityAt = Date.now();

  return activeSession;
}

const server = createServer(async (req, res) => {
  const origin = req.headers.origin;

  if (origin && origin !== ALLOWED_ORIGIN) {
    res.writeHead(403);
    res.end("Origin not allowed");
    return;
  }

  res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method !== "POST") {
    res.writeHead(405);
    res.end("Method not allowed");
    return;
  }

  let body;

  try {
    body = await readBody(req);
  } catch (error) {
    if (error.message === "REQUEST_TOO_LARGE") {
      sendJson(res, 413, { error: "Request too large" });
    } else {
      sendJson(res, 400, { error: "Invalid request body" });
    }
    return;
  }

  try {
    // START: called only after candidate clicks Start Interview
    if (req.url === "/start") {
      if (activeSession || startingSession) {
        sendJson(res, 409, {
          error: "An avatar session is already active or starting.",
        });
        return;
      }

      const session = await startAvatarSession();

      sendJson(res, 200, {
        success: true,
        sessionId: session.id,
        message: "Deva is ready.",
      });
      return;
    }

    // END: called when candidate ends or exits the interview
    if (req.url === "/end") {
      if (!activeSession || activeSession.id !== body.sessionId) {
        sendJson(res, 404, {
          error: "No matching active avatar session.",
        });
        return;
      }

      await closeActiveSession("Candidate ended the interview");

      sendJson(res, 200, {
        success: true,
        message: "Deva session ended.",
      });
      return;
    }

    // All other endpoints require the correct active session
    const session = getSession(body.sessionId);

    if (!session) {
      sendJson(res, 503, {
        error: "No active avatar session. Start the interview first.",
      });
      return;
    }

    // VIDEO SIGNALLING
    if (req.url === "/avatar") {
      const result = await session.avatar.handleView(body);

      sendJson(res, 200, result);
      return;
    }

    // AUDIO STREAMING
    if (req.url === "/audio") {
      if (!body.audioBase64) {
        sendJson(res, 400, {
          error: "Audio data is missing",
        });
        return;
      }

      if (body.sampleRate !== 24000) {
        sendJson(res, 400, {
          error: "Expected 24000 Hz audio",
        });
        return;
      }

      const pcmBuffer = Buffer.from(body.audioBase64, "base64");

      if (pcmBuffer.length === 0 || pcmBuffer.length % 2 !== 0) {
        sendJson(res, 400, {
          error: "Invalid PCM16 audio data",
        });
        return;
      }

      await session.avatar.pushAudio(
        new Uint8Array(
          pcmBuffer.buffer,
          pcmBuffer.byteOffset,
          pcmBuffer.byteLength,
        ),
        { sampleRate: 24000 },
      );

      console.log("PCM16 audio sent to Deva.");

      sendJson(res, 200, { success: true });
      return;
    }

    sendJson(res, 404, { error: "Not found" });

  } catch (error) {
    console.error("Avatar server error:", error.message);

    sendJson(res, 500, {
      error: "Avatar request failed",
    });
  }
});

async function shutdown() {
  if (shuttingDown) return;

  shuttingDown = true;

  if (startingSession) {
    try {
      await startingSession;
    } catch {
      // Session startup failed; continue shutdown.
    }
  }

  await closeActiveSession("Server shutting down");

  if (server.listening) {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log("Avatar server stopped.");
}

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Avatar server: http://localhost:${PORT}`);
  console.log("Start endpoint: /start");
  console.log("Video endpoint: /avatar");
  console.log("Audio endpoint: /audio");
  console.log("End endpoint: /end");
  console.log("No avatar session is running until requested.");
});

process.on("SIGINT", async () => {
  await shutdown();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await shutdown();
  process.exit(0);
});
