import { NextResponse } from "next/server";
import { z } from "zod";
import { GEMINI_FAST_MODEL, generateGeminiWithFallback, hasGeminiKey } from "@/lib/ai-config";
// [PROD_AUTH] import { createClient } from "@/lib/supabase/server";
// [PROD_AUTH] import { DEMO_MODE, DEMO_USER_ID } from "@/lib/demo-config";

const pillars = z.object({
  working_diagnosis: z.boolean(),
  differentials: z.boolean(),
  med_rationale: z.boolean(),
  recovery_timeline: z.boolean(),
  red_flags: z.boolean(),
});

const bodySchema = z.object({
  transcript: z.string().max(30000),
  dismissedPillars: z.array(z.enum([
    "working_diagnosis",
    "differentials",
    "med_rationale",
    "recovery_timeline",
    "red_flags",
  ])),
  captureMode: z.enum(["live_consented", "post_visit_debrief"]),
});

export async function POST(request: Request) {
  if (!hasGeminiKey()) {
    return NextResponse.json({
      keyNotSet: true,
      message: "Key not set: GEMINI_API_KEY is not configured.",
      pillars: null,
      nudge: null,
    });
  }

  // [PROD_AUTH] Demo requests execute without a live session; production restores this check.
  // const supabase = await createClient();
  // const { data: { user } } = await supabase.auth.getUser();
  // const effectiveUserId = user?.id ?? (DEMO_MODE ? DEMO_USER_ID : "");
  // if (!effectiveUserId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const json = await request.json();
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const { transcript, dismissedPillars, captureMode } = parsed.data;
  if (transcript.trim().split(/\s+/).length < 25) {
    return NextResponse.json({
      pillars: { working_diagnosis: false, differentials: false, med_rationale: false, recovery_timeline: false, red_flags: false },
      nudge: null,
    });
  }

  try {
    const prompt = `Evaluate this medical consultation transcript for coverage of exactly these pillars:
working_diagnosis, differentials, med_rationale, recovery_timeline, red_flags.
Return JSON only with boolean values. Ignore whether the transcript uses jargon.
Transcript:
${transcript}`;
    const response = await generateGeminiWithFallback({
      model: GEMINI_FAST_MODEL,
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });
    const coverage = pillars.parse(JSON.parse(response.text?.trim() ?? "{}"));

    const priority = [
      "working_diagnosis",
      "med_rationale",
      "recovery_timeline",
      "red_flags",
      "differentials",
    ] as const;
    const missing = priority.find(
      (pillar) => !coverage[pillar] && !dismissedPillars.includes(pillar),
    );
    if (!missing) return NextResponse.json({ pillars: coverage, nudge: null });

    const questions: Record<typeof missing, string> = {
      working_diagnosis: "Ask: What condition do you think this is?",
      med_rationale: "Ask: Why was this medicine prescribed?",
      recovery_timeline: "Ask: How many days until I should improve?",
      red_flags: "Ask: What warning signs mean I should return?",
      differentials: "Ask: What else could this be?",
    };
    const debriefPrefix: Partial<Record<typeof missing, string>> = {
      working_diagnosis: "Mention: What diagnosis did the doctor give?",
      med_rationale: "Mention: Which medicine and why?",
      recovery_timeline: "Mention: When should symptoms improve?",
      red_flags: "Mention: What warning signs did the doctor give?",
      differentials: "Mention: Did the doctor rule out another condition?",
    };

    return NextResponse.json({
      pillars: coverage,
      nudge: {
        pillar: missing,
        question: captureMode === "live_consented" ? questions[missing] : debriefPrefix[missing],
      },
    });
  } catch (error) {
    console.error("Nudge evaluation failed", error);
    return NextResponse.json({ error: "Nudge unavailable" }, { status: 502 });
  }
}
