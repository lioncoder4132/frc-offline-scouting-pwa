import type { PendingConflict } from "../../state/masterStore";

interface ConflictModalProps {
  conflict: PendingConflict;
  onResolve: (choice: "overwrite" | "keep") => void;
}

export function ConflictModal({ conflict, onResolve }: ConflictModalProps) {
  const { incoming, diffs } = conflict;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflict-modal-title"
    >
      <div className="modal-card">
        <h2 id="conflict-modal-title" style={{ margin: 0, fontSize: "1.2rem" }}>
          Duplicate Match Conflict: Match {incoming.matchNumber} - Team {incoming.teamNumber}
        </h2>
        <p style={{ margin: 0, color: "var(--text-secondary)" }}>
          A record for <code>{incoming.matchKey}</code> already exists with different values.
          Choose whether to keep the existing scan or overwrite it with this new scan.
        </p>

        <table className="diff-table">
          <thead>
            <tr>
              <th>Field</th>
              <th>Existing</th>
              <th>Incoming</th>
            </tr>
          </thead>
          <tbody>
            {diffs.map((diff) => (
              <tr key={diff.fieldId}>
                <td>{diff.label}</td>
                <td>{diff.existingValue}</td>
                <td style={{ color: "#fde68a", fontWeight: 700 }}>{diff.incomingValue}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="qr-actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => onResolve("keep")}
          >
            Keep Existing
          </button>
          <button
            type="button"
            className="btn btn--amber"
            onClick={() => onResolve("overwrite")}
          >
            Overwrite Existing
          </button>
        </div>
      </div>
    </div>
  );
}
