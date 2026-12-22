const API_URL = String(
  import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || "http://localhost:8000"
)
  .trim()
  .replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 30000;

async function apiFetch(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const headers = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {}),
  };

  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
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
      throw new Error("Request timed out after 30 seconds. Please check that the backend is running and retry.");
    }
    if (err instanceof TypeError) {
      throw new Error(
        `Unable to reach BriefReady API at ${API_URL}. Confirm the backend server is running and CORS allows this origin.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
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

export async function analyze(requestText, replies = null, previous = null) {
  const payload = { request_text: requestText };
  if (Array.isArray(replies) && replies.length > 0) {
    payload.replies = replies;
  }
  if (previous) {
    payload.previous = previous;
  }
  return apiFetch("/analyze", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
