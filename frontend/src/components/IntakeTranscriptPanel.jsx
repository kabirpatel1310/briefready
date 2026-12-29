import { useState } from "react";
import { ArrowRight, MessageSquareText, Upload, X } from "lucide-react";
import { parseIntakeTranscript } from "../api";

const MAX_FILE_BYTES = 50 * 1024;
const ALLOWED_EXT_RE = /\.(txt|md)$/i;

export default function IntakeTranscriptPanel({ onUseText }) {
  const [open, setOpen] = useState(false);
  const [rawText, setRawText] = useState("");
  const [filename, setFilename] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [parsed, setParsed] = useState(null);

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setParsed(null);
    if (!ALLOWED_EXT_RE.test(file.name)) {
      setError("Only plain-text .txt and .md files are supported locally.");
      return;
    }
    if (file.size === 0) {
      setError("The selected file is empty.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("File is too large. Keep uploaded .txt / .md files under 50 KB.");
      return;
    }
    try {
      const text = await file.text();
      if (!text.trim()) {
        setError("The selected file contains no readable text.");
        return;
      }
      if (Array.from(text).length > 12000) {
        setError("Transcript exceeds 12,000 characters. Nothing was imported. Split the file first.");
        return;
      }
      setFilename(file.name);
      setRawText(text);
    } catch {
      setError("Could not read this file locally.");
    }
  }

  async function handleParse() {
    if (loading || Array.from(rawText).length > 12000) return;
    setLoading(true);
    setError("");
    setParsed(null);
    try {
      const data = await parseIntakeTranscript({
        raw_text: rawText,
        filename: filename.trim() || null,
      });
      setParsed(data);
    } catch (err) {
      setError(err?.message || "Could not parse this transcript.");
    } finally {
      setLoading(false);
    }
  }

  function handleSendToAnalyzer() {
    if (!parsed?.combined_text) return;
    if (Array.from(parsed.combined_text).length > 5000) {
      setError("Parsed transcript exceeds the 5,000-character analyzer limit. Shorten it before importing.");
      return;
    }
    onUseText?.(parsed.combined_text);
    setRawText("");
    setFilename("");
    setParsed(null);
    setError("");
    setOpen(false);
  }

  if (!open) {
    return (
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-semibold text-[#191B23] transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
        >
          <MessageSquareText className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
          Parse chat transcript
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-left">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#0A0A0A]">Paste chat transcript (stateless parser)</h3>
          <p className="mt-0.5 text-xs text-[#434655]">
            Paste WhatsApp, email, or plain-text conversation lines. Raw transcripts are never saved by the parser or added to localStorage.
          </p>
        </div>
        <button
          type="button"
          aria-label="Close transcript parser"
          onClick={() => setOpen(false)}
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-[#434655] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div>
        <label htmlFor="intake-filename" className="block text-[11px] font-bold text-[#434655]">
          Optional label / filename
        </label>
        <input
          id="intake-filename"
          type="text"
          maxLength={120}
          placeholder="e.g. client-whatsapp.txt"
          value={filename}
          onChange={(e) => setFilename(e.target.value)}
          className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
        />
      </div>

      <div>
        <label htmlFor="intake-raw-text" className="block text-[11px] font-bold text-[#434655]">
          Conversation text
        </label>
        <textarea
          id="intake-raw-text"
          rows={4}
          placeholder={"Client: Website banani hai, login chahiye.\nFreelancer: Delivery kitne time mein?\nClient: 3 weeks mein possible hai?"}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-xs text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 text-xs font-semibold text-[#191B23] hover:bg-slate-50 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#0876ed]">
          <Upload className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
          <span>Load .txt / .md</span>
          <input
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            onChange={handleFileSelect}
            className="sr-only"
          />
        </label>
        <button
          type="button"
          disabled={loading || !rawText.trim() || Array.from(rawText).length > 12000}
          onClick={handleParse}
          className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white hover:bg-[#191B23] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
        >
          {loading ? "Parsing…" : "Parse transcript"}
        </button>
        <span className="text-[11px] text-[#434655]">
          {Array.from(rawText).length.toLocaleString()} / 12,000 chars{" "}
          {Array.from(rawText).length > 12000 ? "— shorten before parsing" : ""}
        </span>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900">
          {error}
        </p>
      )}

      {parsed && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-[#0A0A0A]">
              Parsed {parsed.message_count} turn{parsed.message_count === 1 ? "" : "s"} ({parsed.line_count} line{parsed.line_count === 1 ? "" : "s"})
            </strong>
            <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
              Retained on server: {parsed.retained ? "Yes" : "No"}
            </span>
          </div>

          {parsed.messages.length ? (
            <ul className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
              {parsed.messages.map((m) => (
                <li key={m.id} className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5">
                  <span className="font-bold text-[#0A0A0A]">{m.speaker}</span>
                  {m.timestamp && <span className="ml-1.5 text-[10px] text-slate-500">{m.timestamp}</span>}
                  <p className="mt-0.5 text-[#191B23]">{m.text}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[#434655]">No turns extracted from this input.</p>
          )}

          {parsed.combined_text && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleSendToAnalyzer}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
              >
                <span>Use in request composer</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
