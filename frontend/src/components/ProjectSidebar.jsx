import { useState } from "react";
import { Check, Info, PanelLeftClose, PanelLeftOpen, Pencil, Plus, Trash2, X } from "lucide-react";
import BrandLogo from "./BrandLogo";

export default function ProjectSidebar({
  projects,
  activeProjectId,
  open,
  onToggleOpen,
  onSelectProject,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
  showAboutToggle = false,
  showAboutSections = false,
  onToggleAbout,
}) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");

  function handleCreateSubmit(e) {
    e.preventDefault();
    onCreateProject(newName);
    setNewName("");
    setCreating(false);
  }

  function startRename(project) {
    setEditingId(project.project_id);
    setEditingName(project.name);
  }

  function handleRenameSubmit(e) {
    e.preventDefault();
    if (editingName.trim()) {
      onRenameProject(editingId, editingName.trim());
    }
    setEditingId(null);
    setEditingName("");
  }

  function handleDelete(project) {
    const confirmed = window.confirm(
      `Delete "${project.name}"? This will remove all saved versions and share links in this project from this browser.`
    );
    if (confirmed) {
      onDeleteProject(project.project_id);
    }
  }

  if (!open) {
    return (
      <div className="no-print sticky top-0 z-30 flex h-screen w-[52px] shrink-0 flex-col border-r border-[#E2E8F0] bg-white">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={false}
          aria-label="Open projects sidebar"
          title="Open projects sidebar"
          className="group flex h-full w-full cursor-pointer flex-col items-center pt-3 transition hover:bg-slate-100/80 focus-visible:bg-slate-100/80 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0876ed]"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg group-hover:hidden group-focus-visible:hidden">
            <BrandLogo size="sm" showWordmark={false} />
          </span>
          <span className="hidden h-9 w-9 items-center justify-center rounded-lg bg-slate-200/70 text-[#0A0A0A] group-hover:inline-flex group-focus-visible:inline-flex">
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </span>
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className="no-print fixed inset-0 z-30 bg-slate-950/30 lg:hidden"
        aria-hidden="true"
        onClick={onToggleOpen}
      />

      <aside
        aria-label="Projects sidebar"
        className="no-print fixed inset-y-0 left-0 z-40 flex w-[268px] shrink-0 flex-col border-r border-[#E2E8F0] bg-white shadow-xl lg:sticky lg:top-0 lg:z-20 lg:h-screen lg:shadow-none"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] px-3 py-3">
          <button
            type="button"
            onClick={() => onCreateProject("")}
            aria-label="BriefReady — start a new project"
            className="flex min-w-0 cursor-pointer items-center rounded-lg px-1 py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          >
            <BrandLogo size="sm" showWordmark={true} />
          </button>
          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded={true}
            aria-label="Hide projects sidebar"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-[#434655] transition hover:bg-slate-100 hover:text-[#0A0A0A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-3">
          {creating ? (
            <form onSubmit={handleCreateSubmit} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <label htmlFor="new-project-name" className="block text-[11px] font-bold text-[#434655]">
                New project name
              </label>
              <input
                id="new-project-name"
                type="text"
                autoFocus
                maxLength={80}
                placeholder={`Project ${projects.length + 1}`}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none focus:ring-2 focus:ring-[#0876ed]/25"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="submit"
                  className="inline-flex min-h-[32px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-full bg-[#0A0A0A] px-3 text-xs font-semibold text-white hover:bg-[#191B23] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setNewName("");
                  }}
                  aria-label="Cancel new project"
                  className="inline-flex min-h-[32px] cursor-pointer items-center justify-center rounded-full border border-slate-300 bg-white px-2.5 text-xs text-[#434655] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#0A0A0A] px-4 text-xs font-semibold text-white transition hover:bg-[#191B23] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New project
            </button>
          )}
        </div>

        <nav aria-label="Projects list" className="flex-1 overflow-y-auto px-3 pb-4">
          <ul className="space-y-1">
            {projects.map((project) => {
              const isActive = project.project_id === activeProjectId;
              const isEditing = editingId === project.project_id;

              return (
                <li key={project.project_id}>
                  {isEditing ? (
                    <form onSubmit={handleRenameSubmit} className="flex items-center gap-1 rounded-xl border border-[#0876ed] bg-blue-50/40 p-1.5">
                      <input
                        type="text"
                        autoFocus
                        aria-label={`Rename ${project.name}`}
                        maxLength={80}
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="min-h-[32px] min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 text-xs text-[#0A0A0A] focus:border-[#0876ed] focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Save project name"
                        className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md bg-[#0A0A0A] text-white hover:bg-[#191B23] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0876ed]"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white text-[#434655] hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0876ed]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </form>
                  ) : (
                    <div
                      className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 transition ${
                        isActive
                          ? "bg-[#EFF6FF] text-[#0A0A0A] ring-1 ring-[#BFDBFE]"
                          : "text-[#434655] hover:bg-slate-100 hover:text-[#0A0A0A]"
                      }`}
                    >
                      <button
                        type="button"
                        aria-current={isActive ? "true" : undefined}
                        onClick={() => onSelectProject(project.project_id)}
                        className="min-h-[34px] min-w-0 flex-1 cursor-pointer truncate text-left text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed] rounded-md px-1"
                      >
                        {project.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => startRename(project)}
                        aria-label={`Rename ${project.name}`}
                        className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#434655] transition hover:bg-white hover:text-[#0A0A0A] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0876ed]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(project)}
                        aria-label={`Delete ${project.name}`}
                        className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#434655] transition hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0876ed]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        {showAboutToggle && (
          <div className="mt-auto border-t border-[#E2E8F0] p-3">
            <button
              type="button"
              aria-pressed={showAboutSections}
              onClick={onToggleAbout}
              className="inline-flex min-h-[40px] w-full cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-[#191B23] transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0876ed]"
            >
              <Info className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
              <span>{showAboutSections ? "Hide overview" : "About BriefReady"}</span>
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
