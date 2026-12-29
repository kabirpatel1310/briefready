import { useState } from "react";
import { CheckSquare, Plus, Trash2 } from "lucide-react";

const STATUS_OPTIONS = [
  ["not_started", "Not started"],
  ["in_progress", "In progress"],
  ["completed", "Completed"],
  ["blocked", "Blocked"],
];

const SIDE_BADGE = {
  client: "border-blue-200 bg-blue-50 text-blue-900",
  freelancer: "border-emerald-200 bg-emerald-50 text-emerald-900",
  shared: "border-amber-200 bg-amber-50 text-amber-900",
  unassigned: "border-slate-300 bg-slate-100 text-slate-800",
};

export default function ResponsibilitiesPanel({
  items = [],
  onAdd,
  onStatusChange,
  onDelete,
}) {
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState("client");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState("");

  function handleSubmit(e) {
    e.preventDefault();
    if (!description.trim()) {
      setError("Enter a responsibility description.");
      return;
    }
    setError("");
    onAdd?.({ description: description.trim(), assigned_to: assignedTo, due_date: dueDate });
    setDescription("");
    setDueDate("");
  }

  return (
    <section
      aria-labelledby="responsibilities-heading"
      className="no-print mx-auto max-w-6xl px-4 sm:px-6"
    >
      <div className="instantly-shadow space-y-4 rounded-[24px] border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
              <CheckSquare className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2 id="responsibilities-heading" className="text-lg font-extrabold tracking-tight text-[#0A0A0A]">
              Responsibilities &amp; handoffs
            </h2>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#434655]">
              {items.length} item{items.length === 1 ? "" : "s"}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#434655]">
            Track who is expected to supply content, assets, or decisions. Saved locally in this browser; marking an item completed records your action, not independent verification.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-2 sm:grid-cols-[1fr_140px_150px_auto]">
          <input
            type="text"
            aria-label="Responsibility description"
            maxLength={200}
            placeholder="e.g. Client provides logo and product photos"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
          />
          <select
            aria-label="Assigned side"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
          >
            <option value="client">Client</option>
            <option value="freelancer">Freelancer</option>
            <option value="shared">Shared</option>
            <option value="unassigned">Unassigned</option>
          </select>
          <input
            type="date"
            aria-label="Optional due date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
          />
          <button
            type="submit"
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white hover:bg-[#191B23] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </form>

        {error && (
          <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>
        )}

        {!items.length ? (
          <p className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-[#434655]">
            No responsibility items added yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => (
              <li
                key={item.responsibility_id}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${SIDE_BADGE[item.assigned_to] ?? SIDE_BADGE.unassigned}`}>
                      {item.assigned_to}
                    </span>
                    <strong className="text-[#0A0A0A]">{item.description}</strong>
                  </div>
                  {item.due_date && (
                    <p className="text-[11px] text-[#434655]">Target date (user-entered): {item.due_date}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Status for ${item.description}`}
                    value={item.status}
                    onChange={(e) => onStatusChange?.(item.responsibility_id, e.target.value)}
                    className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-[#191B23]"
                  >
                    {STATUS_OPTIONS.map(([val, label]) => (
                      <option key={val} value={val}>{label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove ${item.description}`}
                    onClick={() => onDelete?.(item.responsibility_id)}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-[#434655] hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
