"use client";

import { useEffect, useState } from "react";
import { Download, FileText, LoaderCircle, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { LOCAL_DATA_MODE } from "@/lib/demo-config";
import { decryptBinaryBlob } from "@/lib/crypto";

export interface EventDocumentRecord {
  id: string;
  event_id: string;
  episode_id: string | null;
  doc_type: string;
  storage_path: string;
  extracted_data: unknown;
  doctor_name: string | null;
  clinic_location: string | null;
  captured_at: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readableValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) {
    return value.map((item) => isRecord(item)
      ? Object.entries(item).map(([key, itemValue]) => `${key.replaceAll("_", " ")}: ${readableValue(itemValue)}`).filter((part) => !part.endsWith(": ")).join(" · ")
      : readableValue(item)).filter(Boolean).join("; ");
  }
  if (isRecord(value)) {
    return Object.entries(value)
      .filter(([key]) => key !== "source_mime_type" && key !== "doc_type")
      .map(([key, item]) => `${key.replaceAll("_", " ")}: ${readableValue(item)}`)
      .filter((part) => !part.endsWith(": "))
      .join("\n");
  }
  return "";
}

export default function DocumentDetailModal({
  document,
  onClose,
}: {
  document: EventDocumentRecord | null;
  onClose: () => void;
}) {
  const [fileState, setFileState] = useState<{
    documentId: string;
    url: string | null;
    mimeType: string | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!document) return;
    const currentDocument = document;
    let active = true;
    let objectUrl: string | null = null;

    if (LOCAL_DATA_MODE) {
      void Promise.resolve().then(() => {
        if (active) {
          setFileState({
            documentId: currentDocument.id,
            url: null,
            mimeType: null,
            error: "Sample documents do not include an original file preview. Extracted clinical fields are shown below.",
          });
        }
      });
      return () => { active = false; };
    }

    async function loadOriginal() {
      try {
        const supabase = createClient();
        const { data: userData, error: authError } = await supabase.auth.getUser();
        if (authError || !userData.user) throw new Error("Your session expired. Please sign in again.");
        const { data: encryptedFile, error: downloadError } = await supabase.storage
          .from("clinical-vault")
          .download(currentDocument.storage_path);
        if (downloadError || !encryptedFile) throw new Error("The encrypted original could not be downloaded.");
        const extracted = isRecord(currentDocument.extracted_data) ? currentDocument.extracted_data : {};
        const mimeType = typeof extracted.source_mime_type === "string"
          ? extracted.source_mime_type
          : "application/octet-stream";
        const plaintext = await decryptBinaryBlob(encryptedFile, mimeType, userData.user.id);
        objectUrl = URL.createObjectURL(plaintext);
        if (active) {
          setFileState({ documentId: currentDocument.id, url: objectUrl, mimeType, error: null });
        } else {
          URL.revokeObjectURL(objectUrl);
          objectUrl = null;
        }
      } catch (loadError) {
        if (active) {
          setFileState({
            documentId: currentDocument.id,
            url: null,
            mimeType: null,
            error: loadError instanceof Error ? loadError.message : "The original document could not be opened.",
          });
        }
      }
    }

    void loadOriginal();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [document]);

  if (!document) return null;
  const currentFileState = fileState?.documentId === document.id ? fileState : null;
  const loading = currentFileState === null;
  const fileUrl = currentFileState?.url ?? null;
  const fileMimeType = currentFileState?.mimeType ?? null;
  const error = currentFileState?.error ?? null;
  function close() {
    setFileState(null);
    onClose();
  }
  const extracted = isRecord(document.extracted_data) ? document.extracted_data : {};
  const displayFields = Object.entries(extracted)
    .filter(([key]) => !["source_mime_type", "doc_type", "raw_extracted_text"].includes(key))
    .map(([key, value]) => ({ label: key.replaceAll("_", " "), value: readableValue(value) }))
    .filter((field) => field.value);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#0F172A]/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="document-detail-title">
      <section className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[32px] bg-white sm:rounded-[28px]">
        <header className="flex shrink-0 items-center justify-between border-b border-[#E6EEF6] px-5 py-4">
          <div className="min-w-0">
            <h2 id="document-detail-title" className="truncate text-base font-bold capitalize">{document.doc_type.replaceAll("_", " ")}</h2>
            <p className="mt-1 truncate text-[11px] text-[#64748B]">
              {[document.doctor_name, document.clinic_location].filter(Boolean).join(" · ") || "Saved clinical document"}
            </p>
          </div>
          <button type="button" onClick={close} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#EEF5FC]" aria-label="Close document details">
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <section className="overflow-hidden rounded-2xl border border-[#E6EEF6] bg-[#F8FBFE]">
            {loading ? (
              <div className="grid h-56 place-items-center text-[#397BB8]">
                <LoaderCircle className="animate-spin" size={25} />
              </div>
            ) : error ? (
              <p className="p-4 text-sm text-[#991B1B]" role="alert">{error}</p>
            ) : fileUrl && fileMimeType === "application/pdf" ? (
              <iframe title="Decrypted original PDF" src={fileUrl} className="h-[55dvh] min-h-64 w-full" />
            ) : fileUrl && fileMimeType?.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fileUrl} alt="Decrypted original document" className="max-h-[55dvh] w-full object-contain" />
            ) : fileUrl ? (
              <div className="flex h-40 flex-col items-center justify-center gap-3 p-4 text-center text-sm text-[#475569]">
                <FileText size={28} />
                <span>Original file is decrypted and ready to download.</span>
                <a href={fileUrl} download className="inline-flex items-center gap-2 rounded-full bg-[#E2F87B] px-4 py-2 text-xs font-semibold text-[#0F172A]">
                  <Download size={14} /> Download original
                </a>
              </div>
            ) : null}
          </section>

          <section className="rounded-2xl bg-[#F8FBFE] p-4">
            <h3 className="text-xs font-bold">Extracted document details</h3>
            {displayFields.length ? (
              <dl className="mt-3 space-y-3">
                {displayFields.map((field) => (
                  <div key={field.label}>
                    <dt className="text-[10px] font-semibold capitalize text-[#64748B]">{field.label}</dt>
                    <dd className="mt-1 whitespace-pre-line text-xs leading-5 text-[#334155]">{field.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-2 text-xs text-[#64748B]">No structured details were extracted.</p>
            )}
          </section>
        </div>

        <footer className="shrink-0 border-t border-[#E6EEF6] bg-white p-4">
          <button type="button" onClick={close} className="h-12 w-full rounded-2xl bg-[#EEF5FC] text-sm font-semibold text-[#475569]">
            Close
          </button>
        </footer>
      </section>
    </div>
  );
}
