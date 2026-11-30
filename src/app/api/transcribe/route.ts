import { NextResponse } from "next/server";
import Groq from "groq-sdk";
import { GROQ_ASR_MODEL, hasGroqKey } from "@/lib/ai-config";
import { INDIAN_PHARMA_ASR_PROMPT } from "@/lib/indian-pharma-lexicon";
// [PROD_AUTH] import { createClient } from "@/lib/supabase/server";
// [PROD_AUTH] import { DEMO_MODE, DEMO_USER_ID } from "@/lib/demo-config";

const silenceHallucinations = new Set([
  "thank you.",
  "thanks for watching.",
  "you",
  "...",
  "subtitles by",
]);

export async function POST(request: Request) {
  if (!hasGroqKey()) {
    return NextResponse.json({
      keyNotSet: true,
      message: "Key not set: GROQ_API_KEY is not configured. Add it in .env to enable live audio transcription.",
      segments: [],
    });
  }

  // [PROD_AUTH] Demo requests execute without a live session; production restores this check.
  // const supabase = await createClient();
  // const { data: { user } } = await supabase.auth.getUser();
  // const effectiveUserId = user?.id ?? (DEMO_MODE ? DEMO_USER_ID : "");
  // if (!effectiveUserId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const form = await request.formData();
    const audio = form.get("audio");
    const offsetValue = form.get("offsetSec");
    if (!(audio instanceof File)) {
      return NextResponse.json({ error: "Audio chunk is required" }, { status: 400 });
    }
    if (typeof offsetValue !== "string" || !Number.isFinite(Number(offsetValue))) {
      return NextResponse.json({ error: "offsetSec is required" }, { status: 400 });
    }
    if (audio.size <= 500) return NextResponse.json({ segments: [] });

    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY!.trim() });
    const result = await groq.audio.transcriptions.create({
      file: audio,
      model: GROQ_ASR_MODEL,
      response_format: "verbose_json",
      prompt: INDIAN_PHARMA_ASR_PROMPT,
      temperature: 0,
    });

    const offsetSec = Number(offsetValue);
    const verboseResult = result as unknown as {
      segments?: { start: number; end: number; text: string }[];
    };
    const segments = (verboseResult.segments ?? [])
      .map((segment) => ({
        start_sec: Math.round((offsetSec + segment.start) * 10) / 10,
        end_sec: Math.round((offsetSec + segment.end) * 10) / 10,
        text: segment.text.trim(),
      }))
      .filter((segment) => {
        const normalized = segment.text.toLowerCase().trim();
        return normalized.length > 0 && !silenceHallucinations.has(normalized);
      });

    return NextResponse.json({ segments });
  } catch (error) {
    console.error("Transcription failed", error);
    return NextResponse.json({ error: "Transcription unavailable" }, { status: 502 });
  }
}
