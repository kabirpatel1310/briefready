import { validAnalysis } from "./utils/analysisValidation.js";
const API_URL = String(
  import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || "http://localhost:8000"
)
  .trim()
  .replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 30000;

async function apiFetch(path, options = {}) {
  const { signal: externalSignal, ...fetchOptions } = options;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const headers = {
    Accept: "application/json",
    ...(fetchOptions.body ? { "Content-Type": "application/json" } : {}),
    ...(fetchOptions.headers || {}),
  };

  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });

    if (!res.ok) {
      let detail = "";
      try {
        const errBody = await res.json();
        if (errBody && typeof errBody.error === "string" && errBody.error.trim()) {
          detail = errBody.error.trim();
        } else if (errBody && typeof errBody.detail === "string" && errBody.detail.trim()) {
          detail = errBody.detail.trim();
        } else if (errBody && typeof errBody.message === "string" && errBody.message.trim()) {
          detail = errBody.message.trim();
        }
      } catch {
        // ignore non-JSON error body
      }

      if (res.status === 422) {
        throw new Error(detail || "Invalid request. Please check your input (1 to 5,000 characters) and retry.");
      }
      if (res.status === 429) {
        throw new Error(detail || "Rate limit reached. Please wait a moment and retry.");
      }
      if (res.status >= 500) {
        throw new Error(detail || `Server error (HTTP ${res.status}). Please try again in a moment.`);
      }
      throw new Error(detail || `Backend returned HTTP ${res.status}.`);
    }

    return await res.json();
  } catch (err) {
    if (err && err.name === "AbortError") {
      if (timedOut) {
        throw new Error("Request timed out after 30 seconds. Please check that the backend is running and retry.");
      }
      throw err;
    }
    if (err instanceof TypeError) {
      throw new Error(
        `Unable to reach BriefReady API at ${API_URL}. Confirm the backend server is running and CORS allows this origin.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function getExamples() {
  try {
    const data = await apiFetch("/examples", { method: "GET" });
    return Array.isArray(data) && data.length > 0 ? data : null;
  } catch {
    return null;
  }
}

export async function analyze(requestText, replies = null, previous = null, signal = undefined) {
  if (typeof requestText !== "string" || !requestText.trim() || Array.from(requestText).length > 5000) {
    throw new Error("Enter a request of 1 to 5,000 characters.");
  }
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(requestText)) {
    throw new Error("The request contains unsupported control characters. Remove them and retry.");
  }
  if (replies != null && (!Array.isArray(replies) || replies.length > 5 || replies.some(r => typeof r !== "string" || !r.trim() || Array.from(r).length > 3000))) {
    throw new Error("Add up to five nonempty replies of 3,000 characters or fewer.");
  }
  const payload = { request_text: requestText };
  if (Array.isArray(replies) && replies.length > 0) {
    payload.replies = replies;
  }
  if (previous) {
    payload.previous = previous;
  }
  const data = await apiFetch("/analyze", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
  if (!validAnalysis(data, requestText)) throw new Error("The analysis response was invalid or evidence did not match the request. Retry without losing your input.");
  return data;
}
