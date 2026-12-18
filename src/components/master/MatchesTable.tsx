import { useState } from "react";
import { GAME_CONFIG } from "../../config/gameConfig";
import { downloadCsvFile, downloadJsonBackup } from "../../export/csvExport";
import { downloadXlsxFile } from "../../export/xlsxExport";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import type { GameConfig, MatchRecord, PointWeights } from "../../types/match";

interface MatchesTableProps {
  records: MatchRecord[];
  config?: GameConfig;
  weights: PointWeights;
  onDeleteRecord: (matchKey: string) => void;
  onClearAll: () => void;
}

export function MatchesTable({
  records,
  config = GAME_CONFIG,
  weights,
  onDeleteRecord,
  onClearAll,
}: MatchesTableProps) {
  const [search, setSearch] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const isCompactMobile = useMediaQuery("(max-width: 719px)");

  const query = search.trim().toLowerCase();
  const visibleRecords = query
    ? records.filter(
        (r) =>
          String(r.teamNumber).includes(query) ||
          String(r.matchNumber).includes(query) ||
          r.scouterName.toLowerCase().includes(query) ||
          r.matchKey.toLowerCase().includes(query),
      )
    : records;

  async function handleExportXlsx() {
    if (exportingXlsx || records.length === 0) return;
    setExportingXlsx(true);
    try {
      await downloadXlsxFile(records, weights, config, config.defaultEventCode);
    } finally {
      setExportingXlsx(false);
    }
  }

  return (
    <div className="panel-card">
      <div className="table-toolbar">
        <div>
          <h2 style={{ margin: 0, fontSize: "1.05rem" }}>
            Collected Matches ({records.length})
          </h2>
          <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
            Stored offline in Master LocalStorage
          </span>
        </div>

        <div className="table-toolbar__actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={records.length === 0 || exportingXlsx}
            onClick={() => void handleExportXlsx()}
          >
            {exportingXlsx ? "Building .xlsx..." : "EXPORT EXCEL (.XLSX)"}
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={records.length === 0}
            onClick={() => downloadCsvFile(records, config.defaultEventCode, config)}
          >
            Export CSV
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={records.length === 0}
            onClick={() => downloadJsonBackup(records, config.defaultEventCode)}
          >
            Backup JSON
          </button>
          {!confirmClear ? (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={records.length === 0}
              onClick={() => setConfirmClear(true)}
            >
              Clear All
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn--danger btn--sm"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
              >
                Confirm Clear ({records.length})
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </div>

      <div style={{ marginBottom: 12 }}>
        <input
          type="search"
          aria-label="Filter matches"
          className="text-input text-input--compact"
          placeholder="Search by team #, match #, or scouter..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {isCompactMobile ? (
        <div className="match-card-list" data-testid="mobile-match-cards">
          {visibleRecords.length === 0 ? (
            <p style={{ textAlign: "center", padding: 20, color: "var(--text-muted)", margin: 0 }}>
              {records.length === 0
                ? "No matches scanned yet."
                : "No matches match your search filter."}
            </p>
          ) : (
            visibleRecords.map((rec) => (
              <div
                key={rec.matchKey}
                className={`match-card ${
                  rec.alliance === "R" ? "match-card--red" : "match-card--blue"
                }`}
              >
                <div className="match-card__top">
                  <div>
                    <span className="mono" style={{ fontWeight: 800, fontSize: "0.95rem" }}>
                      M{rec.matchNumber} · Team {rec.teamNumber}
                    </span>
                    <span
                      style={{
                        marginLeft: 8,
                        fontSize: "0.76rem",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {rec.scouterName}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => onDeleteRecord(rec.matchKey)}
                  >
                    Delete
                  </button>
                </div>

                <div className="match-card__metrics">
                  {config.fields.map((field) => {
                    const val = rec.fields[field.id] ?? field.defaultValue;
                    const display =
                      field.type === "boolean" ? (val ? "Yes" : "No") : String(val);
                    return (
                      <span key={field.id} className="metric-chip">
                        {field.phase.toUpperCase()} {field.label}: {display}
                      </span>
                    );
                  })}
                </div>

                {rec.notes ? (
                  <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                    {rec.notes}
                  </p>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="table-scroll">
          <table className="matches-table">
            <thead>
              <tr>
                <th>Match</th>
                <th>Team</th>
                <th>Alliance</th>
                <th>Scouter</th>
                {config.fields.map((field) => (
                  <th key={field.id}>
                    {field.phase.toUpperCase()} {field.label}
                  </th>
                ))}
                <th>Notes</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={6 + config.fields.length}
                    style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}
                  >
                    {records.length === 0
                      ? "No matches scanned yet."
                      : "No matches match your search filter."}
                  </td>
                </tr>
              ) : (
                visibleRecords.map((rec) => (
                  <tr key={rec.matchKey}>
                    <td className="mono">{rec.matchNumber}</td>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {rec.teamNumber}
                    </td>
                    <td>
                      <span
                        className={`alliance-pill ${
                          rec.alliance === "R" ? "alliance-pill--red" : "alliance-pill--blue"
                        }`}
                      >
                        {rec.alliance === "R" ? "RED" : "BLUE"}
                      </span>
                    </td>
                    <td>{rec.scouterName}</td>
                    {config.fields.map((field) => {
                      const val = rec.fields[field.id] ?? field.defaultValue;
                      const display =
                        field.type === "boolean" ? (val ? "Yes" : "No") : String(val);
                      return (
                        <td key={field.id} className="mono">
                          {display}
                        </td>
                      );
                    })}
                    <td className="notes-cell">{rec.notes || "—"}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => onDeleteRecord(rec.matchKey)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
