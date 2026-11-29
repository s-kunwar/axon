"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  newHealthEventSchema,
  patientProfileInputSchema,
  type NewHealthEventInput,
  type PatientProfileInput,
} from "@/lib/schemas";

export async function createHealthEvent(input: NewHealthEventInput) {
  const parsed = newHealthEventSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Please check the form." };
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return { ok: false as const, error: "Your session expired. Please sign in again." };
  }

  const reviewDays = parsed.data.nextReviewInDays;
  const nextReviewDate = parsed.data.nextReviewDate ?? (reviewDays === undefined
    ? null
    : (() => {
        const dueDate = new Date();
        dueDate.setUTCDate(dueDate.getUTCDate() + reviewDays);
        return dueDate.toISOString().slice(0, 10);
      })());
  const { data, error } = await supabase
    .from("health_events")
    .insert({
      user_id: userData.user.id,
      title: parsed.data.title,
      specialty: parsed.data.specialty || null,
      primary_doctor_name: parsed.data.primaryDoctorName || null,
      primary_clinic_location: parsed.data.primaryClinicLocation || null,
      symptom_onset_date: parsed.data.symptomOnsetDate || null,
      symptom_onset_label: parsed.data.symptomOnsetLabel || null,
      prior_self_medication: parsed.data.priorSelfMedication || null,
      status: parsed.data.status,
      revisit_in_days: parsed.data.status === "revisit_scheduled" ? parsed.data.nextReviewInDays ?? null : null,
      next_review_date: nextReviewDate,
      last_visit_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (error) {
    return { ok: false as const, error: error.message };
  }

  revalidatePath("/dashboard");
  redirect(`/event/${data.id}`);
}

export async function upsertPatientProfile(input: PatientProfileInput) {
  const parsed = patientProfileInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Please check your profile." };
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return { ok: false as const, error: "Your session expired. Please sign in again." };
  }

  const { error } = await supabase.from("patient_profiles").upsert({
    user_id: userData.user.id,
    full_name: parsed.data.full_name ?? userData.user.user_metadata?.full_name ?? null,
    age: parsed.data.age,
    biological_sex: parsed.data.biological_sex,
    drug_allergies: parsed.data.drug_allergies,
    chronic_conditions: parsed.data.chronic_conditions,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  if (error) return { ok: false as const, error: error.message };

  revalidatePath("/dashboard");
  return { ok: true as const };
}
