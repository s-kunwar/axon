"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CaptureMode = "live_consented" | "post_visit_debrief";
export type Pillar =
  | "working_diagnosis"
  | "differentials"
  | "med_rationale"
  | "recovery_timeline"
  | "red_flags";

export interface TranscriptSegment {
  start_sec: number;
  end_sec: number;
  text: string;
}

interface PillarCoverage {
  working_diagnosis: boolean;
  differentials: boolean;
  med_rationale: boolean;
  recovery_timeline: boolean;
  red_flags: boolean;
}

interface ActiveNudge {
  pillar: Pillar;
  question: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: { transcript: string };
  length: number;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: { [index: number]: SpeechRecognitionResultLike; length: number };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const emptyCoverage: PillarCoverage = {
  working_diagnosis: false,
  differentials: false,
  med_rationale: false,
  recovery_timeline: false,
  red_flags: false,
};

export function useConsultationRecorder() {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [confirmedSegments, setConfirmedSegments] = useState<TranscriptSegment[]>([]);
  const [liveSubtitleText, setLiveSubtitleText] = useState("");
  const [pillars, setPillars] = useState<PillarCoverage>(emptyCoverage);
  const [activeNudge, setActiveNudge] = useState<ActiveNudge | null>(null);
  const [isProcessingChunk, setIsProcessingChunk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyNotice, setKeyNotice] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [fastChunkFallback, setFastChunkFallback] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const chunkStreamRef = useRef<MediaStream | null>(null);
  const masterRecorderRef = useRef<MediaRecorder | null>(null);
  const chunkRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const chunkTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const nudgeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const captureModeRef = useRef<CaptureMode>("live_consented");
  const dismissedRef = useRef<Pillar[]>([]);
  const recordingStartMsRef = useRef(0);
  const pausedRef = useRef(false);
  const stoppedRef = useRef(false);
  const segmentsRef = useRef<TranscriptSegment[]>([]);
  const nudgeWordsRef = useRef(0);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioFrameRef = useRef<number | null>(null);
  const chunkDurationRef = useRef(3000);
  const speechEmittedRef = useRef(false);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chunkElapsedRef = useRef(0);
  const processingChunksRef = useRef(0);
  const pendingTranscriptionsRef = useRef<Set<Promise<void>>>(new Set());
  const startNextRecorderRef = useRef<() => void>(() => undefined);
  const lastSpeechRecognitionAtRef = useRef(0);
  const lastGroqSubtitleChunkStartRef = useRef(0);

  const transcribeChunk = useCallback(async (blob: Blob, offsetSec: number, chunkStartedAtMs: number) => {
    if (blob.size <= 500) return;
    try {
      const form = new FormData();
      form.set("audio", blob, "chunk.webm");
      form.set("offsetSec", String(offsetSec));
      const response = await fetch("/api/transcribe", { method: "POST", body: form });
      if (!response.ok) throw new Error("Chunk transcription failed");
      const data = await response.json() as { keyNotSet?: boolean; segments: TranscriptSegment[] };
      if (data.keyNotSet) {
        setKeyNotice(true);
        return;
      }
      if (data.segments.length) {
        segmentsRef.current = [...segmentsRef.current, ...data.segments]
          .sort((left, right) => left.start_sec - right.start_sec);
        setConfirmedSegments(segmentsRef.current);
        if (
          chunkStartedAtMs >= lastGroqSubtitleChunkStartRef.current &&
          lastSpeechRecognitionAtRef.current <= chunkStartedAtMs
        ) {
          setLiveSubtitleText(data.segments.map((segment) => segment.text).join(" ").trim());
          lastGroqSubtitleChunkStartRef.current = chunkStartedAtMs;
        }
        nudgeWordsRef.current += data.segments.reduce(
          (count, segment) => count + segment.text.trim().split(/\s+/).filter(Boolean).length,
          0,
        );
      }
    } catch (chunkError) {
      setError(chunkError instanceof Error ? chunkError.message : "Could not transcribe this audio chunk.");
    }
  }, []);

  const evaluateNudge = useCallback(async () => {
    if (nudgeWordsRef.current < 20) return;
    const transcript = segmentsRef.current.map((segment) => segment.text).join(" ");
    try {
      const response = await fetch("/api/nudge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript,
          dismissedPillars: dismissedRef.current,
          captureMode: captureModeRef.current,
        }),
      });
      if (!response.ok) throw new Error("Nudge check unavailable");
      const data = await response.json() as { keyNotSet?: boolean; pillars: PillarCoverage | null; nudge: ActiveNudge | null };
      if (data.keyNotSet || !data.pillars) {
        if (data.keyNotSet) setKeyNotice(true);
        return;
      }
      setPillars(data.pillars);
      setActiveNudge(data.nudge);
      nudgeWordsRef.current = 0;
    } catch {
      // Nudges are non-blocking and may be retried on the next interval.
    }
  }, []);

  const startNextRecorder = useCallback(() => {
    if (!chunkStreamRef.current || stoppedRef.current || pausedRef.current) return;
    const recorder = new MediaRecorder(chunkStreamRef.current);
    chunkRecorderRef.current = recorder;
    const chunkStartedAtMs = Date.now();
    const chunkStartSec = Math.round((chunkStartedAtMs - recordingStartMsRef.current) / 1000);
    recorder.ondataavailable = (event) => {
      if (event.data.size === 0) return;
      processingChunksRef.current += 1;
      setIsProcessingChunk(true);
      const transcription = transcribeChunk(event.data, chunkStartSec, chunkStartedAtMs);
      pendingTranscriptionsRef.current.add(transcription);
      void transcription.finally(() => {
        pendingTranscriptionsRef.current.delete(transcription);
        processingChunksRef.current -= 1;
        setIsProcessingChunk(processingChunksRef.current > 0);
      });
    };
    recorder.onstop = () => {
      if (!stoppedRef.current && !pausedRef.current) {
        window.setTimeout(() => startNextRecorderRef.current(), 0);
      }
    };
    recorder.start();
  }, [transcribeChunk]);

  const startRecording = useCallback(async (mode: CaptureMode) => {
    setError(null);
    setKeyNotice(false);
    setElapsedSeconds(0);
    stoppedRef.current = false;
    pausedRef.current = false;
    speechEmittedRef.current = false;
    chunkDurationRef.current = 3000;
    setFastChunkFallback(false);
    captureModeRef.current = mode;
    segmentsRef.current = [];
    dismissedRef.current = [];
    recordingStartMsRef.current = Date.now();
    lastSpeechRecognitionAtRef.current = 0;
    lastGroqSubtitleChunkStartRef.current = 0;
    nudgeWordsRef.current = 0;
    setConfirmedSegments([]);
    setPillars(emptyCoverage);
    setActiveNudge(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      chunkStreamRef.current = stream.clone();
      const masterRecorder = new MediaRecorder(stream);
      masterRecorderRef.current = masterRecorder;
      masterRecorder.start();
      startNextRecorderRef.current = startNextRecorder;
      const AudioContextClass =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        const audioContext = new AudioContextClass();
        const source = audioContext.createMediaStreamSource(stream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;
        const values = new Uint8Array(analyser.frequencyBinCount);
        const updateLevel = () => {
          analyser.getByteFrequencyData(values);
          let sum = 0;
          for (const value of values) sum += value;
          const average = sum / values.length;
          const currentLevel = Math.min(100, Math.round((average / 120) * 100));
          setAudioLevel((previous) => Math.round(previous * 0.65 + currentLevel * 0.35));
          audioFrameRef.current = requestAnimationFrame(updateLevel);
        };
        updateLevel();
      }
      startNextRecorder();

      elapsedTimerRef.current = setInterval(() => {
        if (!pausedRef.current) {
          setElapsedSeconds((seconds) => seconds + 1);
          chunkElapsedRef.current += 1000;
        }
      }, 1000);
      chunkElapsedRef.current = 0;
      chunkTimerRef.current = setInterval(() => {
        if (
          pausedRef.current ||
          !chunkRecorderRef.current ||
          chunkElapsedRef.current < chunkDurationRef.current
        ) return;
        chunkElapsedRef.current = 0;
        if (chunkRecorderRef.current.state === "recording") chunkRecorderRef.current.stop();
      }, 1000);
      nudgeTimerRef.current = setInterval(() => void evaluateNudge(), 45000);

      const SpeechRecognition = (
        window as typeof window & {
          SpeechRecognition?: SpeechRecognitionConstructor;
          webkitSpeechRecognition?: SpeechRecognitionConstructor;
        }
      ).SpeechRecognition ?? (
        window as typeof window & {
          webkitSpeechRecognition?: SpeechRecognitionConstructor;
        }
      ).webkitSpeechRecognition;

      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = "en-IN";
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.onresult = (event) => {
          speechEmittedRef.current = true;
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (!event.results[i].isFinal) interim += ` ${event.results[i][0].transcript}`;
          }
          const currentSpeech = interim.trim();
          if (currentSpeech) lastSpeechRecognitionAtRef.current = Date.now();
          setLiveSubtitleText(currentSpeech);
        };
        recognition.onerror = () => setLiveSubtitleText("");
        recognition.onend = () => {
          if (!stoppedRef.current && !pausedRef.current) {
            window.setTimeout(() => {
              if (!stoppedRef.current && !pausedRef.current) {
                try {
                  recognition.start();
                } catch {
                  // The browser may already have restarted recognition.
                }
              }
            }, 0);
          }
        };
        recognitionRef.current = recognition;
        recognition.start();
      }
      fallbackTimerRef.current = setTimeout(() => {
        if (speechEmittedRef.current) return;
        const analyser = analyserRef.current;
        if (analyser) {
          const values = new Uint8Array(analyser.frequencyBinCount);
          analyser.getByteFrequencyData(values);
          const average = values.reduce((sum, value) => sum + value, 0) / values.length;
          if (average > 9.6) {
            chunkDurationRef.current = 3000;
            setFastChunkFallback(true);
          }
        }
      }, 4000);
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : "Microphone access is unavailable.");
    }
  }, [evaluateNudge, startNextRecorder]);

  const pauseRecording = useCallback(() => {
    if (!chunkRecorderRef.current || chunkRecorderRef.current.state !== "recording") return;
    chunkRecorderRef.current.pause();
    masterRecorderRef.current?.pause();
    pausedRef.current = true;
    setIsPaused(true);
    recognitionRef.current?.stop();
  }, []);

  const resumeRecording = useCallback(() => {
    if (!chunkRecorderRef.current || chunkRecorderRef.current.state !== "paused") return;
    chunkRecorderRef.current.resume();
    masterRecorderRef.current?.resume();
    pausedRef.current = false;
    setIsPaused(false);
    try { recognitionRef.current?.start(); } catch { /* Recognition may already be active. */ }
  }, []);

  const stopAndFinalize = useCallback(() => {
    stoppedRef.current = true;
    pausedRef.current = false;
    if (chunkTimerRef.current) clearInterval(chunkTimerRef.current);
    if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
    if (nudgeTimerRef.current) clearInterval(nudgeTimerRef.current);
    if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
    if (audioFrameRef.current) cancelAnimationFrame(audioFrameRef.current);
    recognitionRef.current?.stop();
    setLiveSubtitleText("");

    return new Promise<{ audio: Blob; segments: TranscriptSegment[] }>((resolve, reject) => {
      const masterRecorder = masterRecorderRef.current;
      if (!masterRecorder || masterRecorder.state === "inactive") {
        reject(new Error("The audio recording is not active."));
        return;
      }

      const masterBlobs: Blob[] = [];
      const masterStopped = new Promise<Blob>((resolveMaster, rejectMaster) => {
        masterRecorder.addEventListener("stop", () => {
          const masterBlob = masterBlobs[0];
          if (!masterBlob || masterBlob.size === 0) {
            rejectMaster(new Error("The audio recording is empty."));
            return;
          }
          resolveMaster(masterBlob);
        }, { once: true });
      });
      masterRecorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) masterBlobs.push(event.data);
      });

      const chunkRecorder = chunkRecorderRef.current;
      const chunkStopped = new Promise<void>((resolveChunk) => {
        if (!chunkRecorder || chunkRecorder.state === "inactive") {
          resolveChunk();
          return;
        }
        chunkRecorder.addEventListener("stop", () => resolveChunk(), { once: true });
        chunkRecorder.stop();
      });
      if (masterRecorder.state === "paused") masterRecorder.resume();
      masterRecorder.stop();

      void Promise.all([masterStopped, chunkStopped])
        .then(async ([audio]) => {
          await Promise.all(pendingTranscriptionsRef.current);
          chunkStreamRef.current?.getTracks().forEach((track) => track.stop());
          streamRef.current?.getTracks().forEach((track) => track.stop());
          resolve({ audio, segments: [...segmentsRef.current] });
        })
        .catch((stopError: unknown) => {
          chunkStreamRef.current?.getTracks().forEach((track) => track.stop());
          streamRef.current?.getTracks().forEach((track) => track.stop());
          reject(stopError);
        });
    });
  }, []);

  const dismissNudge = useCallback((pillar: Pillar) => {
    dismissedRef.current = [...dismissedRef.current.filter((item) => item !== pillar), pillar];
    setActiveNudge(null);
  }, []);

  useEffect(() => () => {
    stoppedRef.current = true;
    if (chunkTimerRef.current) clearInterval(chunkTimerRef.current);
    if (elapsedTimerRef.current) clearInterval(elapsedTimerRef.current);
    if (nudgeTimerRef.current) clearInterval(nudgeTimerRef.current);
    if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
    if (audioFrameRef.current) cancelAnimationFrame(audioFrameRef.current);
    recognitionRef.current?.stop();
    if (chunkRecorderRef.current?.state !== "inactive") chunkRecorderRef.current?.stop();
    if (masterRecorderRef.current?.state !== "inactive") masterRecorderRef.current?.stop();
    chunkStreamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  return {
    startRecording,
    pauseRecording,
    resumeRecording,
    stopAndFinalize,
    dismissNudge,
    elapsedSeconds,
    confirmedSegments,
    liveSubtitleText,
    pillars,
    activeNudge,
    isProcessingChunk,
    error,
    keyNotice,
    isPaused,
    audioLevel,
    fastChunkFallback,
  };
}
