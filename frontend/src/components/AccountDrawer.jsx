import { useState } from "react";
import {
  BookmarkPlus,
  Check,
  History,
  LogOut,
  Trash2,
  User,
  UserCog,
  X,
} from "lucide-react";

function checkPasswordRules(pw) {
  return [
    { label: "At least 6 characters", ok: pw.length >= 6 },
    { label: "Uppercase letter (A–Z)", ok: /[A-Z]/.test(pw) },
    { label: "Lowercase letter (a–z)", ok: /[a-z]/.test(pw) },
    { label: "Number (0–9)", ok: /\d/.test(pw) },
    { label: "Special character (!@#$...)", ok: /[^A-Za-z0-9]/.test(pw) },
  ];
}

function PasswordRulesChecklist({ password }) {
  const rules = checkPasswordRules(password);
  return (
    <ul className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px]">
      {rules.map((r) => (
        <li
          key={r.label}
          className={`flex items-center gap-1.5 font-medium ${
            r.ok ? "text-teal-700" : "text-slate-500"
          }`}
        >
          <span
            className={`flex h-3.5 w-3.5 items-center justify-center rounded-full ${
              r.ok ? "bg-teal-600 text-white" : "bg-slate-200 text-slate-400"
            }`}
          >
            <Check className="h-2.5 w-2.5" />
          </span>
          <span>{r.label}</span>
        </li>
      ))}
    </ul>
  );
}

export default function AccountDrawer({
  open,
  onClose,
  user,
  chats,
  canSaveCurrent,
  onLogin,
  onSignup,
  onLogout,
  onUpdateProfile,
  onDeleteAccount,
  onSaveCurrentChat,
  onLoadChat,
  onDeleteChat,
}) {
  const [authMode, setAuthMode] = useState("login"); // login | signup
  const [tab, setTab] = useState("chats"); // chats | profile
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Auth form fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roleTitle, setRoleTitle] = useState("Freelancer");

  // Profile edit fields
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!open) return null;

  const isPasswordValid = (pw) => checkPasswordRules(pw).every((r) => r.ok);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (authMode === "signup" && !isPasswordValid(password)) {
      setError("Please satisfy all 5 password requirements.");
      return;
    }
    setBusy(true);
    try {
      if (authMode === "login") {
        await onLogin({ email, password });
      } else {
        await onSignup({ name, email, password, role_title: roleTitle });
      }
      setPassword("");
      setTab("chats");
    } catch (err) {
      setError(err?.message || "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleProfileSubmit(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (newPassword && !isPasswordValid(newPassword)) {
      setError("New password must satisfy all 5 password requirements.");
      return;
    }
    setBusy(true);
    try {
      await onUpdateProfile({
        name: editName.trim() || user.name,
        role_title: editRole.trim() || user.role_title,
        ...(newPassword ? { current_password: currentPassword, new_password: newPassword } : {}),
      });
      setCurrentPassword("");
      setNewPassword("");
      setNotice("Profile updated successfully.");
    } catch (err) {
      setError(err?.message || "Failed to update profile.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteMe() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await onDeleteAccount();
      setConfirmDelete(false);
      setAuthMode("login");
    } catch (err) {
      setError(err?.message || "Could not delete account.");
    } finally {
      setBusy(false);
    }
  }

  function openProfileTab() {
    if (user) {
      setEditName(user.name);
      setEditRole(user.role_title || "Freelancer");
    }
    setError("");
    setNotice("");
    setConfirmDelete(false);
    setTab("profile");
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Account and saved brief history"
    >
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl animate-fade-slide-up">
        {/* Drawer header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-950 text-xs font-extrabold text-white">
              {user ? user.name.slice(0, 2).toUpperCase() : <User className="h-4 w-4" />}
            </span>
            <div>
              <div className="text-sm font-extrabold text-slate-950">
                {user ? user.name : "Account & History"}
              </div>
              <div className="text-xs text-slate-500">
                {user ? `${user.role_title} · ${user.email}` : "Sign in to save & reopen briefs"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account panel"
            className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs font-semibold text-teal-800">
              {notice}
            </div>
          )}

          {!user ? (
            <div>
              <div className="grid grid-cols-2 rounded-full border border-slate-200 bg-slate-100 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setError("");
                  }}
                  className={`rounded-full py-2 transition ${
                    authMode === "login" ? "bg-slate-950 text-white shadow-xs" : "text-slate-600"
                  }`}
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signup");
                    setError("");
                  }}
                  className={`rounded-full py-2 transition ${
                    authMode === "signup" ? "bg-slate-950 text-white shadow-xs" : "text-slate-600"
                  }`}
                >
                  Create account
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="mt-5 space-y-3.5">
                {authMode === "signup" && (
                  <>
                    <div>
                      <label htmlFor="auth-name" className="block text-xs font-bold text-slate-700">
                        Full name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Tiya Rai"
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="auth-role" className="block text-xs font-bold text-slate-700">
                        Role
                      </label>
                      <input
                        id="auth-role"
                        type="text"
                        value={roleTitle}
                        onChange={(e) => setRoleTitle(e.target.value)}
                        placeholder="Freelancer / Studio Lead"
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-bold text-slate-700">
                    Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@studio.com"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-bold text-slate-700">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="e.g. Brief#1"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                  {authMode === "signup" && <PasswordRulesChecklist password={password} />}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-full bg-slate-950 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {busy
                    ? "Please wait..."
                    : authMode === "login"
                      ? "Log in to BriefReady"
                      : "Create account"}
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Logged-in Tabs */}
              <div className="grid grid-cols-2 rounded-full border border-slate-200 bg-slate-100 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setNotice("");
                    setTab("chats");
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 transition ${
                    tab === "chats" ? "bg-slate-950 text-white shadow-xs" : "text-slate-600"
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  <span>Saved chats ({chats.length})</span>
                </button>
                <button
                  type="button"
                  onClick={openProfileTab}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 transition ${
                    tab === "profile" ? "bg-slate-950 text-white shadow-xs" : "text-slate-600"
                  }`}
                >
                  <UserCog className="h-3.5 w-3.5" />
                  <span>Profile</span>
                </button>
              </div>

              {tab === "chats" ? (
                <div className="space-y-3">
                  {canSaveCurrent && (
                    <button
                      type="button"
                      onClick={async () => {
                        setError("");
                        try {
                          await onSaveCurrentChat();
                          setNotice("Current brief saved to your history.");
                        } catch (err) {
                          setError(err?.message || "Failed to save brief.");
                        }
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-800 transition hover:bg-blue-100"
                    >
                      <BookmarkPlus className="h-4 w-4" />
                      <span>Save current analysis &amp; brief</span>
                    </button>
                  )}

                  {chats.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                      No saved chats yet. Analyze any client request and click &ldquo;Save current
                      analysis &amp; brief&rdquo; to revisit it anytime.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {chats.map((chat) => (
                        <div
                          key={chat.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-blue-300 hover:bg-white"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onLoadChat(chat);
                                onClose();
                              }}
                              className="flex-1 text-left"
                            >
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-slate-950">
                                  {chat.title}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    chat.approved
                                      ? "bg-teal-100 text-teal-800"
                                      : "bg-amber-100 text-amber-900"
                                  }`}
                                >
                                  {chat.approved ? "Approved" : "Draft"}
                                </span>
                              </div>
                              <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                                {chat.request_text}
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => onDeleteChat(chat.id)}
                              aria-label={`Delete saved chat ${chat.title}`}
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <form onSubmit={handleProfileSubmit} className="space-y-3">
                    <div>
                      <label htmlFor="prof-name" className="block text-xs font-bold text-slate-700">
                        Display name
                      </label>
                      <input
                        id="prof-name"
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm"
                      />
                    </div>

                    <div>
                      <label htmlFor="prof-role" className="block text-xs font-bold text-slate-700">
                        Role
                      </label>
                      <input
                        id="prof-role"
                        type="text"
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm"
                      />
                    </div>

                    <div className="border-t border-slate-100 pt-3">
                      <div className="text-xs font-bold text-slate-700">
                        Change password (optional)
                      </div>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Current password"
                        aria-label="Current password"
                        className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm"
                      />
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="New password"
                        aria-label="New password"
                        className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm"
                      />
                      {newPassword && <PasswordRulesChecklist password={newPassword} />}
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-full bg-slate-950 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                    >
                      {busy ? "Saving..." : "Save profile changes"}
                    </button>
                  </form>

                  <div className="space-y-2 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={async () => {
                        setError("");
                        setNotice("");
                        setAuthMode("login");
                        await onLogout();
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Log out</span>
                    </button>

                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="flex w-full items-center justify-center gap-2 rounded-full border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>Delete account</span>
                      </button>
                    ) : (
                      <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3 text-center">
                        <p className="text-xs font-semibold text-rose-900">
                          Delete your account and all saved briefs permanently?
                        </p>
                        <div className="mt-2.5 flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            className="flex-1 rounded-full border border-slate-300 bg-white py-1.5 text-xs font-bold text-slate-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleDeleteMe}
                            disabled={busy}
                            className="flex-1 rounded-full bg-rose-600 py-1.5 text-xs font-bold text-white"
                          >
                            Confirm delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
