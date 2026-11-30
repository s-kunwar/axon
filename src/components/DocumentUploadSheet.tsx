"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";
import { FileText, LoaderCircle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LOCAL_DATA_MODE, DEMO_USER_ID } from "@/lib/demo-config";
import { saveEventDocument } from "@/lib/data-store";
import { encryptBinaryBlob } from "@/lib/crypto";
import type { EventDocument } from "@/types/clinical";
import KeyNotSetNotice from "@/components/KeyNotSetNotice";

type DocType = "prescription" | "lab_report" | "doctor_note" | "pharmacy_bill";

const options: { value: DocType; label: string }[] = [
  { value: "prescription", label: "Prescription" },
  { value: "lab_report", label: "Lab Report" },
  { value: "doctor_note", label: "Doctor Note" },
  { value: "pharmacy_bill", label: "Pharmacy Bill" },
];

export default function DocumentUploadSheet({
  eventId,
  episodeId,
  open: controlledOpen,
  onClose,
  hideTrigger = false,
  defaultDoctorName = "",
  defaultClinicLocation = "",
}: {
  eventId: string;
  episodeId?: string;
  open?: boolean;
  onClose?: () => void;
  hideTrigger?: boolean;
  defaultDoctorName?: string | null;
  defaultClinicLocation?: string | null;
}) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const [docType, setDocType] = useState<DocType>("prescription");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [keyNotSet, setKeyNotSet] = useState(false);
  const [doctorName, setDoctorName] = useState(defaultDoctorName ?? "");
  const [clinicLocation, setClinicLocation] = useState(defaultClinicLocation ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function close() {
    setInternalOpen(false);
    setError(null);
    setProgress(null);
    setSuccessMessage(null);
    setKeyNotSet(false);
    setFile(null);
    setPreview(null);
    onClose?.();
  }

  async function compressImage(source: File): Promise<Blob> {
    if (!source.type.startsWith("image/")) return source;
    const bitmap = await createImageBitmap(source);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image preview could not be created.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Image compression failed.")), "image/jpeg", 0.82),
    );
  }

  async function readAsBase64(source: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("The selected file could not be read."));
      reader.onload = () => {
        if (typeof reader.result !== "string") {
          reject(new Error("The selected file could not be encoded."));
          return;
        }
        const separator = reader.result.indexOf(",");
        if (separator < 0) {
          reject(new Error("The selected file could not be encoded."));
          return;
        }
        resolve(reader.result.slice(separator + 1));
      };
      reader.readAsDataURL(source);
    });
  }

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setError(null);
    setKeyNotSet(false);
    setPreview(URL.createObjectURL(selected));
  }

  async function upload() {
    if (!file) {
      setError("Choose a document or take a photo first.");
      return;
    }
    setError(null);
    try {
      if (LOCAL_DATA_MODE) {
        setProgress("Saving demo document...");
        const blob = await compressImage(file);
        const mimeType = file.type === "application/pdf" ? "application/pdf" : blob.type || file.type;
        const documentRecord: EventDocument = {
          id: crypto.randomUUID(),
          event_id: eventId,
          episode_id: episodeId ?? null,
          user_id: DEMO_USER_ID,
          doc_type: docType,
          storage_path: `demo://${eventId}/${crypto.randomUUID()}`,
          extracted_data: {
            doc_type: docType,
            source_mime_type: mimeType,
            demo_upload: true,
            summary: "Demo document saved locally. Extracted clinical fields are available in this event timeline.",
          },
          doctor_name: doctorName.trim() || null,
          clinic_location: clinicLocation.trim() || null,
          captured_at: new Date().toISOString(),
        };
        await saveEventDocument(documentRecord);
        setSuccessMessage("Document saved to the sample workspace. Open it from the event timeline to inspect its details.");
        router.refresh();
        return;
      }

      setProgress("Encrypting file...");
      const supabase = createClient();
      const { data: userData, error: authError } = await supabase.auth.getUser();
      if (authError || !userData.user) throw new Error("Your session expired. Please sign in again.");

      const blob = await compressImage(file);
      const encrypted = await encryptBinaryBlob(blob, userData.user.id);
      const storagePath = `${userData.user.id}/${eventId}/${crypto.randomUUID()}.enc`;
      const { error: uploadError } = await supabase.storage
        .from("clinical-vault")
        .upload(storagePath, encrypted, { contentType: "application/octet-stream", upsert: false });
      if (uploadError) throw new Error("The document could not be uploaded.");

      setProgress("Reading prescription & lab values...");
      const imageBase64 = await readAsBase64(blob);
      const mimeType = file.type === "application/pdf"
        ? "application/pdf"
        : blob.type || file.type;

      const response = await fetch("/api/parse-document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          episodeId: episodeId ?? null,
          docType,
          storagePath,
          imageBase64,
          mimeType,
          doctorName,
          clinicLocation,
        }),
      });
      const parseResult = await response.json() as {
        keyNotSet?: boolean;
        error?: string;
        document?: {
          doctor_name?: string | null;
          clinic_location?: string | null;
        };
      };
      if (parseResult.keyNotSet) {
        setKeyNotSet(true);
        const { error: cleanupError } = await supabase.storage.from("clinical-vault").remove([storagePath]);
        if (cleanupError) throw new Error("AI is not configured, and the encrypted upload could not be removed from storage.");
        setProgress(null);
        return;
      }
      if (!response.ok) {
        throw new Error(parseResult.error ?? "The document could not be read.");
      }

      const parsedDoctorName = parseResult.document?.doctor_name?.trim();
      const parsedClinicLocation = parseResult.document?.clinic_location?.trim();
      if (parsedDoctorName) setDoctorName(parsedDoctorName);
      if (parsedClinicLocation) setClinicLocation(parsedClinicLocation);
      const attribution = [parsedDoctorName, parsedClinicLocation].filter(Boolean).join(" · ");
      setSuccessMessage(
        attribution
          ? `Document saved and analyzed. Detected: ${attribution}`
          : "Document saved and analyzed. Extracted details are available in the event timeline.",
      );
      router.refresh();

      setProgress("Updating clinical reasoning...");
      if (episodeId) {
        const synthesisResponse = await fetch("/api/synthesize-episode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId, episodeId, segments: [] }),
        });
        const synthesisResult = await synthesisResponse.json() as { keyNotSet?: boolean; error?: string };
        if (synthesisResult.keyNotSet) {
          setKeyNotSet(true);
        } else if (!synthesisResponse.ok) {
          throw new Error(synthesisResult.error ?? "The document was saved, but the consultation summary could not be refreshed.");
        }
      }
      setProgress(null);
    } catch (uploadCatchError) {
      setError(uploadCatchError instanceof Error ? uploadCatchError.message : "Document upload failed.");
      setProgress(null);
    }
  }

  if (!open) {
    if (hideTrigger) return null;
    return (
      <div className="fixed bottom-5 left-1/2 z-30 flex w-full max-w-md -translate-x-1/2 justify-end px-5">
        <button type="button" onClick={() => setInternalOpen(true)} className="flex h-14 items-center gap-2 rounded-full bg-[#E2F87B] px-5 text-sm font-semibold text-[#0F172A] shadow-lg transition hover:bg-[#D4EE5E]" aria-label="Snap Prescription / Report">
          <FileText size={21} />
          Snap Prescription / Report
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/30" role="dialog" aria-modal="true">
      <div className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[32px] bg-white">
        <div className="flex shrink-0 items-center justify-between border-b border-[#D7E4F1] px-5 py-3">
          <h2 className="text-lg font-bold">Add Document / Report</h2>
          <button type="button" onClick={close} className="grid h-10 w-10 place-items-center rounded-full bg-[#EEF5FC]" aria-label="Close">
            <X size={19} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2">
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setDocType(option.value)}
                className={`h-12 rounded-xl border text-xs font-semibold ${docType === option.value ? "border-[#6CA4DE] bg-[#EEF5FC] text-[#397BB8]" : "border-[#D7E4F1] text-[#475569]"}`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-[#475569]">
              Doctor / Lab Name
              <input value={doctorName} onChange={(event) => setDoctorName(event.target.value)} placeholder="Name from document" className="mt-1.5 h-11 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-xs font-normal text-[#0F172A] outline-none focus:border-[#6CA4DE]" />
            </label>
            <label className="text-xs font-semibold text-[#475569]">
              Clinic / Hospital
              <input value={clinicLocation} onChange={(event) => setClinicLocation(event.target.value)} placeholder="Clinic or lab" className="mt-1.5 h-11 w-full rounded-xl border border-[#D7E4F1] bg-[#F8FBFE] px-3 text-xs font-normal text-[#0F172A] outline-none focus:border-[#6CA4DE]" />
            </label>
          </div>

          <input ref={inputRef} type="file" accept="image/*,application/pdf" capture="environment" onChange={selectFile} className="hidden" />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-xl border border-[#D7E4F1] bg-[#FAF9F6]"
          >
            {preview ? (
              file?.type === "application/pdf" ? (
                <span className="flex flex-col items-center gap-2 px-4 text-center text-sm text-[#475569]">
                  <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#FEF3C7] text-[#92400E]">
                    <FileText size={23} />
                  </span>
                  <span className="rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[10px] font-bold text-[#92400E]">PDF DOCUMENT</span>
                  <span className="max-w-full truncate">{file.name}</span>
                </span>
              ) : file?.type.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="Document preview" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="px-4 text-sm text-[#475569]">{file?.name}</span>
              )
            ) : (
              <span className="text-sm font-bold text-[#475569]">Take Photo or Choose File</span>
            )}
          </button>
          {progress && <p className="flex items-center gap-2 text-xs font-bold text-[#0F766E]"><LoaderCircle className="animate-spin" size={14} />{progress}</p>}
          {keyNotSet && <KeyNotSetNotice />}
          {error && <p className="text-sm text-[#991B1B]" role="alert">{error}</p>}
          {successMessage && <p className="rounded-xl bg-[#DCFCE7] p-3 text-xs font-semibold leading-5 text-[#166534]" role="status">{successMessage}</p>}
        </div>

        <footer className="flex shrink-0 gap-3 border-t border-[#D7E4F1] bg-white p-4">
          <button type="button" onClick={close} disabled={!!progress} className="h-[52px] flex-1 rounded-2xl border border-[#D7E4F1] bg-white text-[15px] font-semibold text-[#475569] disabled:opacity-60">
            Cancel
          </button>
          <button type="button" onClick={successMessage ? close : () => void upload()} disabled={!!progress} className="h-[52px] flex-[1.4] rounded-2xl bg-[#E2F87B] text-[14px] font-semibold text-[#0F172A] disabled:opacity-60">
            {successMessage ? "Done" : "Encrypt & Analyze Document"}
          </button>
        </footer>
      </div>
    </div>
  );
}
