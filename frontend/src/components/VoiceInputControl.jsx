import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Mic, MicOff, Square, X } from "lucide-react";

const SPEECH_LANGUAGES = [
  { code: "en-IN", label: "English (India)" },
  { code: "en-US", label: "English (US)" },
  { code: "hi-IN", label: "Hindi (India)" },
];

export function getSpeechRecognitionConstructor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function mapSpeechError(errorCode) {
  switch (errorCode) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission was denied. Allow microphone access in your browser settings or type your request instead.";
    case "audio-capture":
      return "No microphone was found on this device. Check your audio input and try again.";
    case "no-speech":
      return "No speech was detected. Click Start listening and speak clearly near your microphone.";
    case "network":
      return "Speech recognition needs a network connection in this browser. Check your connection and try again.";
    case "aborted":
      return "";
    default:
      return "Voice recognition could not continue. You can try again or paste/type your request.";
  }
}

export default function VoiceInputControl({
  onApplyText,
  hasExistingText = false,
  resetKey = null,
}) {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState("en-IN");
  const [status, setStatus] = useState("idle"); // idle | listening | processing | completed | error
  const [finalTranscript, setFinalTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [disclosed, setDisclosed] = useState(false);

  const recognitionRef = useRef(null);
  const cancelledRef = useRef(false);
  const supported = Boolean(getSpeechRecognitionConstructor());

  function stopInstance(abort = false) {
    const rec = recognitionRef.current;
    if (!rec) return;
    try {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      if (abort) rec.abort();
      else rec.stop();
    } catch {
      // ignore if already stopped
    }
    recognitionRef.current = null;
  }

  // Cleanup microphone & recognition resources on unmount or project switch
  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      stopInstance(true);
    };
  }, []);

  useEffect(() => {
    stopInstance(true);
    setStatus("idle");
    setInterimTranscript("");
    setConfirmReplace(false);
  }, [resetKey]);

  function startListening() {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      setStatus("error");
      setErrorMsg("This browser does not support built-in speech recognition. Use Chrome, Edge, or Safari, or type your request.");
      return;
    }

    // Prevent duplicate concurrent sessions
    stopInstance(true);
    cancelledRef.current = false;
    setErrorMsg("");
    setInterimTranscript("");
    setConfirmReplace(false);
    setDisclosed(true);

    try {
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        let interim = "";
        let finalized = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) {
            finalized += `${piece} `;
          } else {
            interim += piece;
          }
        }
        if (finalized.trim()) {
          setFinalTranscript((prev) => `${prev ? `${prev.trim()} ` : ""}${finalized.trim()}`);
        }
        setInterimTranscript(interim.trim());
      };

      rec.onerror = (event) => {
        const msg = mapSpeechError(event?.error);
        if (msg) {
          setErrorMsg(msg);
          setStatus("error");
        }
        setInterimTranscript("");
      };

      rec.onend = () => {
        recognitionRef.current = null;
        setInterimTranscript("");
        if (cancelledRef.current) {
          setStatus("idle");
          return;
        }
        setStatus((prev) => {
          if (prev === "error") return "error";
          return "completed";
        });
      };

      recognitionRef.current = rec;
      setStatus("listening");
      rec.start();
    } catch {
      recognitionRef.current = null;
      setStatus("error");
      setErrorMsg("Could not start microphone recognition. Check browser permissions and try again.");
    }
  }

  function handleStop() {
    cancelledRef.current = false;
    setStatus("processing");
    stopInstance(false);
    setInterimTranscript("");
    setStatus((prev) => (prev === "processing" ? "completed" : prev));
  }

  function handleCancel() {
    cancelledRef.current = true;
    stopInstance(true);
    setInterimTranscript("");
    setFinalTranscript("");
    setErrorMsg("");
    setConfirmReplace(false);
    setStatus("idle");
  }

  function handleAppend() {
    const clean = finalTranscript.trim();
    if (!clean) return;
    onApplyText?.(clean, "append");
    setConfirmReplace(false);
    setStatus("idle");
    setOpen(false);
  }

  function handleReplace() {
    const clean = finalTranscript.trim();
    if (!clean) return;
    if (hasExistingText && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    onApplyText?.(clean, "replace");
    setConfirmReplace(false);
    setStatus("idle");
    setOpen(false);
  }

  const combinedPreview = [finalTranscript.trim(), interimTranscript.trim()].filter(Boolean).join(" ");

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open voice input"
        className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#4580f7] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
      >
        <Mic className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
        <span>Voice input</span>
      </button>
    );
  }

  return (
    <div
      role="region"
      aria-label="Voice requirement dictation"
      className="mt-3 rounded-2xl border border-[#BFDBFE] bg-[#F8FAFC] p-3.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex h-7 w-7 items-center justify-center rounded-full ${
              status === "listening" ? "bg-rose-100 text-rose-700 animate-pulse" : "bg-[#EFF6FF] text-[#2563EB]"
            }`}
          >
            {status === "listening" ? <Mic className="h-3.5 w-3.5" aria-hidden="true" /> : <MicOff className="h-3.5 w-3.5" aria-hidden="true" />}
          </span>
          <strong className="text-[#0F172A]">Voice input</strong>
          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#475569] border border-[#E2E8F0]">
            {status === "listening"
              ? "Listening…"
              : status === "processing"
              ? "Processing…"
              : status === "completed"
              ? "Ready to review"
              : status === "error"
              ? "Error"
              : "Idle"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="voice-lang-select" className="sr-only">
            Speech recognition language
          </label>
          <select
            id="voice-lang-select"
            value={lang}
            disabled={status === "listening"}
            onChange={(e) => setLang(e.target.value)}
            className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-semibold text-[#0F172A]"
          >
            {SPEECH_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-label="Close voice input"
            onClick={() => {
              stopInstance(true);
              setStatus("idle");
              setOpen(false);
            }}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#475569] hover:bg-slate-200"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {!disclosed && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950">
          Browser speech recognition may send audio to your browser vendor&rsquo;s speech service. It is{" "}
          <strong>not guaranteed offline</strong>. Transcripts are never auto-submitted — you review and edit first.
        </p>
      )}

      {!supported && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-950">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Built-in speech recognition is unavailable in this browser. Try Chrome, Edge, or Safari — or type/upload your requirements instead.
          </span>
        </p>
      )}

      {errorMsg && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] font-semibold text-rose-900">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {status !== "listening" ? (
          <button
            type="button"
            disabled={!supported}
            onClick={startListening}
            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full bg-[#2563EB] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            {finalTranscript ? "Resume listening" : "Start listening"}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStop}
            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full bg-rose-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            Stop
          </button>
        )}

        <button
          type="button"
          onClick={handleCancel}
          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#334155] hover:bg-slate-100"
        >
          Cancel
        </button>
      </div>

      <div className="mt-2.5">
        <label htmlFor="voice-transcript-preview" className="mb-1 block text-[11px] font-semibold text-[#475569]">
          Editable transcript preview {interimTranscript ? "(live caption updating…)" : ""}
        </label>
        <textarea
          id="voice-transcript-preview"
          rows={3}
          value={status === "listening" && interimTranscript ? combinedPreview : finalTranscript}
          onChange={(e) => setFinalTranscript(e.target.value)}
          placeholder="Click Start listening and speak your requirements (English or Hindi)…"
          className="w-full rounded-xl border border-[#CBD5E1] bg-white p-2.5 text-xs leading-relaxed text-[#0F172A] focus:border-[#4580f7] focus:outline-none focus:ring-2 focus:ring-[#4580f7]/20"
        />
      </div>

      {finalTranscript.trim() && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAppend}
            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full bg-[#0F172A] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#1E293B]"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Append to request
          </button>
          <button
            type="button"
            onClick={handleReplace}
            className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${
              confirmReplace
                ? "border-amber-500 bg-amber-100 text-amber-950"
                : "border-[#CBD5E1] bg-white text-[#334155] hover:bg-slate-100"
            }`}
          >
            {confirmReplace ? "Confirm replace existing text?" : "Replace request"}
          </button>
        </div>
      )}
    </div>
  );
}
