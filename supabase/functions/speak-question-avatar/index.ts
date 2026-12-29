
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const SARVAM_API_URL = "https://api.sarvam.ai/text-to-speech";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      {
        status: 405,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  }

  try {
    const SARVAM_API_KEY = Deno.env.get("SARVAM_API_KEY");

    if (!SARVAM_API_KEY) {
      throw new Error("Sarvam API key is not configured.");
    }

    const body = await req.json();
    const text = body?.text;

    if (typeof text !== "string" || !text.trim()) {
      return new Response(
        JSON.stringify({ error: "A valid text value is required." }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    if (text.trim().length > 3500) {
      return new Response(
        JSON.stringify({ error: "Text must not exceed 3500 characters." }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    const sarvamResponse = await fetch(SARVAM_API_URL, {
      method: "POST",
      headers: {
        "api-subscription-key": SARVAM_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: text.trim(),
        model: "bulbul:v4-flash",
        speaker: "ashutosh_hi_conversational",
        language_code: "en-IN",
        pace: 1.0,
        speech_sample_rate: 24000,
        output_audio_codec: "linear16",
      }),
    });

    if (!sarvamResponse.ok) {
      const errorDetails = await sarvamResponse.text();

      console.error(
        "Sarvam TTS request failed:",
        sarvamResponse.status,
        errorDetails,
      );

      return new Response(
        JSON.stringify({
          error: "Sarvam speech generation failed.",
          status: sarvamResponse.status,
        }),
        {
          status: 502,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    const result = await sarvamResponse.json();
    const audioBase64 = result?.audios?.[0];

    if (!audioBase64) {
      throw new Error("Sarvam returned no audio data.");
    }

    return new Response(
      JSON.stringify({
        audioBase64,
        contentType: "audio/pcm",
        sampleRate: 24000,
        audioFormat: "linear16",
        speaker: "ashutosh_hi_conversational",
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  } catch (error) {
    console.error("Avatar speech function error:", error);

    return new Response(
      JSON.stringify({
        error: "Unable to generate avatar speech.",
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  }
});
