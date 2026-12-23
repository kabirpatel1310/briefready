// Read-only sections also used by the approved print view.
export default function BriefOutput({ snapshot, includeFields = false }) {
  return (
    <div className="space-y-4 break-words">
      {includeFields && (
        <div className="space-y-3">
          <h2 className="text-xl font-bold">{snapshot.title}</h2>
          {snapshot.fields.map((f, index) => (
            <div key={index} className="print-break-inside-avoid">
              <h3 className="font-bold">{f.name} — {f.edited ? "User-edited (not source-confirmed)" : f.status}</h3>
              <p className="whitespace-pre-wrap">{f.value || "To be confirmed"}</p>
              {!f.edited && f.quote && <p className="text-xs">Evidence: “{f.quote}”</p>}
            </div>
          ))}
        </div>
      )}
      <section>
        <h3 className="text-sm font-bold">Confirmed deliverables checklist</h3>
        {snapshot.checklist.length ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {snapshot.checklist.map((c, i) => <li key={i}>{c.item}</li>)}
          </ul>
        ) : <p className="mt-1 text-sm text-slate-600">None confirmed yet.</p>}
      </section>
      {snapshot.manual_checklist.length > 0 && (
        <section>
          <h3 className="text-sm font-bold">User-edited deliverables (not source-confirmed)</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {snapshot.manual_checklist.map((c, i) => <li key={i}>{c.item}</li>)}
          </ul>
        </section>
      )}
      <section>
        <h3 className="text-sm font-bold">Exclusions</h3>
        {snapshot.exclusions.length ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {snapshot.exclusions.map((e, i) => <li key={i}>{e.text}{e.quote ? ` (“${e.quote}”)` : ""}</li>)}
          </ul>
        ) : <p className="mt-1 text-sm text-slate-600">None stated.</p>}
      </section>
      <section>
        <h3 className="text-sm font-bold">Ranked client questions</h3>
        {snapshot.questions.length ? (
          <ol className="mt-2 space-y-2 text-sm">
            {snapshot.questions.map((q, i) => <li key={i}><strong>P{q.priority}.</strong> {q.text}{q.why && <p className="text-xs text-slate-600">{q.why}</p>}</li>)}
          </ol>
        ) : <p className="mt-1 text-sm text-slate-600">No open questions.</p>}
      </section>
    </div>
  );
}
