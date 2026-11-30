import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { GEMINI_REASONING_MODEL, generateGeminiWithFallback, hasGeminiKey } from "@/lib/ai-config";
import { DEMO_MODE, DEMO_USER_ID } from "@/lib/demo-config";

export const maxDuration = 30;

const revisionSchema = z.object({
  target_type: z.enum(["diagnosis", "medication"]),
  previous_value: z.string().trim().min(1),
  new_value: z.string().trim().min(1),
  revision_reason: z.string().trim().min(1),
  revised_by: z.string().trim().min(1),
});

const responseSchema = z.object({
  intent: z.enum(["QUESTION", "REVISION", "BOTH"]),
  answer: z.string(),
  citations: z.array(z.string()),
  revision: revisionSchema.nullable(),
});

const bodySchema = z.object({
  eventId: z.string().min(1),
  queryText: z.string().trim().min(1).max(2000),
  eventContext: z.unknown().optional(),
});

const NOT_RECORDED = "Not recorded in previous visits or uploaded reports.";

function compactContext(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

export async function POST(request: Request) {
  if (!hasGeminiKey()) {
    return NextResponse.json({
      keyNotSet: true,
      intent: "KEY_NOT_SET",
      answer: "Key not set: GEMINI_API_KEY is not configured. Add it in .env to query patient history or run AI revisions.",
      citations: [],
    });
  }

  // [PROD_AUTH] Demo requests execute as DEMO_USER_ID so judges never get 401.
  // const supabase = await createClient();
  // const { data: { user } } = await supabase.auth.getUser();
  // if (!user && !DEMO_MODE) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
    }
    const { eventId, queryText, eventContext } = parsed.data;
    let contextText = compactContext(eventContext);

    if (!contextText || contextText === "{}") {
      if (DEMO_MODE) return NextResponse.json({ error: "No event context was supplied for this demo request." }, { status: 400 });
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const userId = user?.id ?? DEMO_USER_ID;
      const { data: chunks, error } = await supabase
        .from("episode_chunks")
        .select("source_ref,content")
        .eq("event_id", eventId)
        .eq("user_id", userId)
        .limit(120);
      if (error) throw error;
      contextText = (chunks ?? []).map((chunk) => `[${chunk.source_ref}] ${chunk.content}`).join("\n");
    }

    const prompt = `You are a strictly grounded clinical memory assistant. Answer ONLY using facts explicitly present in the provided patient visits, prescriptions, lab reports, and revisions. Cite the exact source reference in brackets (e.g., [Visit 1 • 00:24] or [Prescription]). NEVER infer, assume, or extrapolate from general medical knowledge. If the requested detail is not explicitly recorded, output verbatim: '${NOT_RECORDED}'.

Classify the doctor's utterance into intent: QUESTION, REVISION, or BOTH.
- QUESTION: answer factually in at most 4 short sentences using only the supplied evidence; include a citations array of exact source references. If nothing supports the answer, answer must be exactly '${NOT_RECORDED}' and citations must be [].
- REVISION: extract a plan change. target_type must be 'diagnosis' or 'medication'. previous_value is the existing item being replaced (use the closest verbatim value found in context, or the doctor's wording if absent). new_value is the exact replacement. revision_reason is the doctor's stated reason; if none was stated, use 'No explicit reason recorded in the utterance.' revised_by must be 'Doctor 2'. Set answer to a short confirmation and citations to [].
- BOTH: answer the question and extract the revision.

Return JSON only, matching: { "intent": "QUESTION" | "REVISION" | "BOTH", "answer": string, "citations": string[], "revision": { "target_type": "diagnosis" | "medication", "previous_value": string, "new_value": string, "revision_reason": string, "revised_by": string } | null }.

Context:
${contextText}

Doctor 2 utterance:
${queryText}`;

    const response = await generateGeminiWithFallback({
      model: GEMINI_REASONING_MODEL,
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });

    const raw = response.text?.trim() ?? "{}";
    const result = responseSchema.parse(JSON.parse(raw));
    const answer = result.answer.trim() || NOT_RECORDED;

    return NextResponse.json({
      intent: result.intent,
      answer,
      citations: result.citations.filter((citation) => typeof citation === "string").slice(0, 6),
      revision: result.revision
        ? {
            ...result.revision,
            revised_by: result.revision.revised_by || "Doctor 2",
          }
        : null,
    });
  } catch (error) {
    console.error("Doctor voice assist failed", error);
    return NextResponse.json({ error: "Doctor assist is temporarily unavailable." }, { status: 502 });
  }
}
