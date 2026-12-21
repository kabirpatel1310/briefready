import mockData from "./mock/exampleResponse.json";

const API_URL = String(import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
const USE_MOCK = String(import.meta.env.VITE_USE_MOCK || "false").toLowerCase() === "true";
const REQUEST_TIMEOUT_MS = 45000;
const TOKEN_STORAGE_KEY = "briefready_auth_token";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

async function apiFetch(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const token = getStoredToken();
  const headers = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    if (!res.ok) {
      let detail = `Backend returned HTTP ${res.status}.`;
      try {
        const errBody = await res.json();
        if (errBody && typeof errBody.error === "string") {
          detail = errBody.error;
        }
      } catch {
        // ignore JSON parse failure
      }
      if (res.status === 429) {
        throw new Error("Rate limit reached (20 requests/min). Please wait a moment and retry.");
      }
      throw new Error(detail);
    }
    return await res.json();
  } catch (err) {
    if (err && err.name === "AbortError") {
      throw new Error("Request timed out after 25 seconds. Please check that the backend is running and retry.");
    }
    if (err instanceof TypeError) {
      const target = API_URL || "the configured API origin";
      throw new Error(
        `Unable to reach BriefReady API at ${target}. Confirm the backend server is running and CORS allows this origin.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function getExamples() {
  if (USE_MOCK) {
    await sleep(200);
    return mockData.examples;
  }
  try {
    const data = await apiFetch("/examples", { method: "GET" });
    return Array.isArray(data) && data.length > 0 ? data : mockData.examples;
  } catch {
    return mockData.examples;
  }
}

export async function analyze(requestText, replies = null, previous = null) {
  if (USE_MOCK) {
    await sleep(600);
    const matched = mockData.responses[requestText.trim()] || mockData.responses["Build a modern website quickly."];
    return JSON.parse(JSON.stringify(matched));
  }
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

export async function signup({ name, email, password, role_title }) {
  const data = await apiFetch("/auth/signup", {
    method: "POST",
    body: JSON.stringify({ name, email, password, role_title }),
  });
  setStoredToken(data.token);
  return data;
}

export async function login({ email, password }) {
  const data = await apiFetch("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  setStoredToken(data.token);
  return data;
}

export async function logout() {
  try {
    if (getStoredToken()) {
      await apiFetch("/auth/logout", { method: "POST" });
    }
  } finally {
    setStoredToken("");
  }
}

export async function fetchProfile() {
  return apiFetch("/auth/me", { method: "GET" });
}

export async function updateProfile(payload) {
  return apiFetch("/auth/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteAccount() {
  const res = await apiFetch("/auth/me", { method: "DELETE" });
  setStoredToken("");
  return res;
}

export async function fetchChats() {
  return apiFetch("/chats", { method: "GET" });
}

export async function saveChat(payload) {
  return apiFetch("/chats", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateChat(chatId, payload) {
  return apiFetch(`/chats/${chatId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteChat(chatId) {
  return apiFetch(`/chats/${chatId}`, { method: "DELETE" });
}
