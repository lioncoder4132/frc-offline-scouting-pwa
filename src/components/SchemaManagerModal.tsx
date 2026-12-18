import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import jsQR from "jsqr";
import { QRCodeSVG } from "qrcode.react";
import { getSchemaId, getWireSchemaHeader } from "../config/gameConfig";
import {
  decodeSchemaFromQr,
  downloadSchemaJson,
  encodeSchemaToQr,
  getSchemaDisplayName,
  importSchemaFromJson,
  slugifySchemaId,
  validateAndNormalizeSchema,
} from "../config/schemaRegistry";
import type { FieldPhase, GameConfig, GameFieldConfig, MatchType } from "../types/match";

interface SchemaManagerModalProps {
  isOpen: boolean;
  allSchemas: readonly GameConfig[];
  activeSchema: GameConfig;
  hasActiveDraft: boolean;
  initialTab?: "list" | "editor" | "share";
  onClose: () => void;
  onSelectSchema: (schemaId: string) => void;
  onSaveCustomSchema: (schema: GameConfig, previousId?: string) => void;
  onDeleteCustomSchema: (schemaId: string) => void;
}

type ModalTab = "list" | "editor" | "share";

interface DraftField {
  key: string;
  id: string;
  phase: FieldPhase;
  label: string;
  type: "counter" | "boolean" | "select";
  min: number;
  max: string;
  points: number;
  optionsText: string;
  optionPointsText: string;
}

function fieldToDraft(f: GameFieldConfig, idx: number): DraftField {
  const opts = f.options ?? ["None", "Option1"];
  const optPts = opts.map((o) => String(f.optionPoints?.[o] ?? 0)).join(", ");
  return {
    key: `${f.id}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    id: f.id,
    phase: f.phase,
    label: f.label,
    type: f.type,
    min: f.min ?? 0,
    max: f.max !== undefined ? String(f.max) : "",
    points: f.type === "counter" ? (f.pointsPerUnit ?? 0) : (f.pointsWhenTrue ?? 0),
    optionsText: opts.join(", "),
    optionPointsText: optPts,
  };
}

function createBlankDraftField(phase: FieldPhase = "teleop"): DraftField {
  return {
    key: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    id: "",
    phase,
    label: "New Metric",
    type: "counter",
    min: 0,
    max: "",
    points: 1,
    optionsText: "None, Low, High",
    optionPointsText: "0, 5, 10",
  };
}

export function SchemaManagerModal({
  isOpen,
  allSchemas,
  activeSchema,
  hasActiveDraft,
  initialTab = "list",
  onClose,
  onSelectSchema,
  onSaveCustomSchema,
  onDeleteCustomSchema,
}: SchemaManagerModalProps) {
  const [tab, setTab] = useState<ModalTab>(initialTab);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Editor state
  const [editingOriginalId, setEditingOriginalId] = useState<string | undefined>(undefined);
  const [schemaName, setSchemaName] = useState("");
  const [schemaYear, setSchemaYear] = useState("2026");
  const [schemaVersion, setSchemaVersion] = useState("v1");
  const [defaultEventCode, setDefaultEventCode] = useState("2026custom");
  const [defaultMatchType, setDefaultMatchType] = useState<MatchType>("qm");
  const [teamLabel, setTeamLabel] = useState("");
  const [draftFields, setDraftFields] = useState<DraftField[]>([]);
  const [editorError, setEditorError] = useState<string | null>(null);

  // Share / Import state
  const [shareSchemaId, setShareSchemaId] = useState<string>(() => getSchemaId(activeSchema));
  const [copiedConfigQr, setCopiedConfigQr] = useState(false);
  const [importText, setImportText] = useState("");
  const [importMessage, setImportMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [scanningConfigQr, setScanningConfigQr] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setShareSchemaId(getSchemaId(activeSchema));
      setImportMessage(null);
      setEditorError(null);
    } else {
      setScanningConfigQr(false);
    }
  }, [isOpen, initialTab, activeSchema]);

  useEffect(() => {
    if (!isOpen || !scanningConfigQr) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let timerId: number | undefined;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera API unavailable in this browser.");
        return;
      }
      try {
        setCameraError(null);
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        timerId = window.setInterval(() => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState < 2) return;
          const w = video.videoWidth;
          const h = video.videoHeight;
          if (!w || !h) return;
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, w, h);
          const img = ctx.getImageData(0, 0, w, h);
          const code = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" });
          if (code?.data) {
            const res = decodeSchemaFromQr(code.data);
            if (res.ok) {
              const uniqueSchema = ensureUniqueCustomId(res.schema);
              onSaveCustomSchema(uniqueSchema);
              if (!hasActiveDraft) {
                onSelectSchema(getSchemaId(uniqueSchema));
              }
              setScanningConfigQr(false);
              setImportMessage({
                ok: true,
                text: `Scanned & imported "${getSchemaDisplayName(uniqueSchema)}"!`,
              });
              setTab("list");
            }
          }
        }, 120);
      } catch (err) {
        if (!cancelled) {
          setCameraError(err instanceof Error ? err.message : "Could not open camera.");
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearInterval(timerId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen, scanningConfigQr, hasActiveDraft, onSaveCustomSchema, onSelectSchema]);

  if (!isOpen) return null;

  function ensureUniqueCustomId(schema: GameConfig, editingId?: string): GameConfig {
    const builtInIds = new Set(allSchemas.filter((s) => s.isBuiltIn).map((s) => getSchemaId(s)));
    const baseId = getSchemaId(schema);
    if (!builtInIds.has(baseId) && (editingId === baseId || !allSchemas.some((s) => getSchemaId(s) === baseId))) {
      return schema;
    }
    if (editingId && !builtInIds.has(editingId) && editingId === baseId) {
      return schema;
    }
    let suffix = 2;
    let candidate = `${baseId}-${suffix}`;
    while (allSchemas.some((s) => getSchemaId(s) === candidate)) {
      suffix++;
      candidate = `${baseId}-${suffix}`;
    }
    return { ...schema, id: candidate };
  }

  function openEditorForNew() {
    setEditingOriginalId(undefined);
    setSchemaName("Custom Game");
    setSchemaYear("2026");
    setSchemaVersion("v1");
    setDefaultEventCode("2026off");
    setDefaultMatchType("qm");
    setTeamLabel("");
    setDraftFields([
      createBlankDraftField("auto"),
      createBlankDraftField("teleop"),
      createBlankDraftField("endgame"),
    ]);
    setEditorError(null);
    setTab("editor");
  }

  function openEditorForClone(source: GameConfig, isEditExisting: boolean) {
    setEditingOriginalId(isEditExisting ? getSchemaId(source) : undefined);
    setSchemaName(isEditExisting ? getSchemaDisplayName(source) : `${getSchemaDisplayName(source)} Copy`);
    setSchemaYear(source.year ? String(source.year) : "2026");
    setSchemaVersion(source.schemaVersion || "v1");
    setDefaultEventCode(source.defaultEventCode || "2026custom");
    setDefaultMatchType(source.defaultMatchType || "qm");
    setTeamLabel(source.branding.teamLabel || "");
    setDraftFields(source.fields.map((f, idx) => fieldToDraft(f, idx)));
    setEditorError(null);
    setTab("editor");
  }

  function moveField(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= draftFields.length) return;
    const next = [...draftFields];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item!);
    setDraftFields(next);
  }

  function updateDraftField(index: number, patch: Partial<DraftField>) {
    setDraftFields((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function handleSaveEditor(e: FormEvent) {
    e.preventDefault();
    const usedIds = new Set<string>();
    const builtFields: GameFieldConfig[] = [];

    for (let i = 0; i < draftFields.length; i++) {
      const df = draftFields[i]!;
      const rawId = df.id.trim() || slugifySchemaId(`${df.phase}_${df.label}_${i + 1}`).replace(/-/g, "_");
      let finalId = rawId.replace(/[^a-zA-Z0-9_-]/g, "") || `field_${i + 1}`;
      if (usedIds.has(finalId)) {
        finalId = `${finalId}_${i + 1}`;
      }
      usedIds.add(finalId);

      if (df.type === "counter") {
        const parsedMax = df.max.trim() === "" ? undefined : Number.parseInt(df.max, 10);
        builtFields.push({
          id: finalId,
          phase: df.phase,
          label: df.label,
          type: "counter",
          defaultValue: df.min,
          min: df.min,
          ...(parsedMax !== undefined && Number.isFinite(parsedMax) ? { max: parsedMax } : {}),
          pointsPerUnit: df.points,
        });
      } else if (df.type === "boolean") {
        builtFields.push({
          id: finalId,
          phase: df.phase,
          label: df.label,
          type: "boolean",
          defaultValue: false,
          pointsWhenTrue: df.points,
        });
      } else {
        const opts = df.optionsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const ptsList = df.optionPointsText
          .split(",")
          .map((s) => Number(s.trim()));
        const optionPoints: Record<string, number> = {};
        opts.forEach((opt, idx) => {
          const val = ptsList[idx];
          optionPoints[opt] = typeof val === "number" && Number.isFinite(val) ? val : 0;
        });
        builtFields.push({
          id: finalId,
          phase: df.phase,
          label: df.label,
          type: "select",
          defaultValue: opts[0] ?? "None",
          options: opts,
          optionPoints,
        });
      }
    }

    const parsedYear = Number.parseInt(schemaYear, 10);
    const candidate = {
      id: editingOriginalId ?? slugifySchemaId(schemaName),
      name: schemaName,
      year: Number.isFinite(parsedYear) ? parsedYear : undefined,
      schemaVersion,
      branding: {
        title: "FRC TELEMETRY",
        teamLabel,
      },
      defaultEventCode,
      defaultMatchType,
      fields: builtFields,
    };

    const validated = validateAndNormalizeSchema(candidate);
    if (!validated.ok) {
      setEditorError(validated.error);
      return;
    }

    const finalSchema = ensureUniqueCustomId(validated.schema, editingOriginalId);
    onSaveCustomSchema(finalSchema, editingOriginalId);
    if (!hasActiveDraft) {
      onSelectSchema(getSchemaId(finalSchema));
    }
    setEditorError(null);
    setTab("list");
  }

  function handleJsonUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        const res = importSchemaFromJson(reader.result);
        if (!res.ok) {
          setImportMessage({ ok: false, text: res.error });
          return;
        }
        const uniqueSchema = ensureUniqueCustomId(res.schema);
        onSaveCustomSchema(uniqueSchema);
        if (!hasActiveDraft) {
          onSelectSchema(getSchemaId(uniqueSchema));
        }
        setImportMessage({
          ok: true,
          text: `Imported "${getSchemaDisplayName(uniqueSchema)}" from JSON!`,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function handleImportConfigString(e: FormEvent) {
    e.preventDefault();
    const trimmed = importText.trim();
    if (!trimmed) return;
    const res = trimmed.startsWith("CFG1|")
      ? decodeSchemaFromQr(trimmed)
      : importSchemaFromJson(trimmed);
    if (!res.ok) {
      setImportMessage({ ok: false, text: res.error });
      return;
    }
    const uniqueSchema = ensureUniqueCustomId(res.schema);
    onSaveCustomSchema(uniqueSchema);
    if (!hasActiveDraft) {
      onSelectSchema(getSchemaId(uniqueSchema));
    }
    setImportText("");
    setImportMessage({
      ok: true,
      text: `Imported "${getSchemaDisplayName(uniqueSchema)}"!`,
    });
  }

  const shareSchema =
    allSchemas.find((s) => getSchemaId(s) === shareSchemaId) ?? activeSchema;
  const shareQrPayload = encodeSchemaToQr(shareSchema);
  const qrTooDense = shareQrPayload.length > 1850;

  async function handleCopyConfigQr() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareQrPayload);
      }
      setCopiedConfigQr(true);
      window.setTimeout(() => setCopiedConfigQr(false), 1800);
    } catch {
      setCopiedConfigQr(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Game Schema Manager">
      <div className="modal-card schema-modal-card">
        <div className="schema-modal__header">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Game Schemas &amp; Configs</h2>
            <p style={{ margin: "2px 0 0", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
              Each schema keeps its own isolated matches, history, and point weights.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            style={{ whiteSpace: "nowrap", flexShrink: 0 }}
            onClick={onClose}
          >
            Close ✕
          </button>
        </div>

        <div className="master-tabs" role="tablist" aria-label="Schema manager tabs">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "list"}
            className={`master-tab-btn ${tab === "list" ? "master-tab-btn--active" : ""}`}
            onClick={() => setTab("list")}
          >
            Schemas ({allSchemas.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "editor"}
            className={`master-tab-btn ${tab === "editor" ? "master-tab-btn--active" : ""}`}
            onClick={() => {
              if (draftFields.length === 0) openEditorForNew();
              else setTab("editor");
            }}
          >
            Editor
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "share"}
            className={`master-tab-btn ${tab === "share" ? "master-tab-btn--active" : ""}`}
            onClick={() => setTab("share")}
          >
            Share / Import
          </button>
        </div>

        {hasActiveDraft && (
          <div className="status-banner status-banner--conflict" style={{ fontSize: "0.84rem" }}>
            An active match is in progress. Finish or discard it before switching active schemas.
          </div>
        )}

        {tab === "list" && (
          <div className="field-stack">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn btn--primary btn--sm" onClick={openEditorForNew}>
                + New Custom Schema
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setTab("share")}
              >
                Import JSON / Config QR
              </button>
            </div>

            <div className="schema-list">
              {allSchemas.map((schema) => {
                const id = getSchemaId(schema);
                const isActive = id === getSchemaId(activeSchema);
                return (
                  <div
                    key={id}
                    className={`schema-card ${isActive ? "schema-card--active" : ""}`}
                  >
                    <div className="schema-card__top">
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <strong style={{ fontSize: "0.96rem" }}>{getSchemaDisplayName(schema)}</strong>
                          {schema.year && <span className="schema-badge">{schema.year}</span>}
                          <span className="schema-badge">
                            {schema.isBuiltIn ? "Built-in" : "Custom"}
                          </span>
                          {isActive && <span className="schema-badge schema-badge--active">ACTIVE</span>}
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 4 }}>
                          {schema.fields.length} fields · Event: {schema.defaultEventCode} · QR Header:{" "}
                          <code className="mono">{getWireSchemaHeader(schema)}</code>
                        </div>
                      </div>

                      <div className="schema-card__actions">
                        {!isActive && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            disabled={hasActiveDraft}
                            onClick={() => {
                              onSelectSchema(id);
                              onClose();
                            }}
                          >
                            Use Schema
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() => openEditorForClone(schema, false)}
                        >
                          Duplicate
                        </button>
                        {!schema.isBuiltIn && (
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => openEditorForClone(schema, true)}
                          >
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => {
                            setShareSchemaId(id);
                            setTab("share");
                          }}
                        >
                          Share
                        </button>
                        {!schema.isBuiltIn &&
                          (confirmDeleteId === id ? (
                            <>
                              <button
                                type="button"
                                className="btn btn--danger btn--sm"
                                onClick={() => {
                                  onDeleteCustomSchema(id);
                                  setConfirmDeleteId(null);
                                }}
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                className="btn btn--ghost btn--sm"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => setConfirmDeleteId(id)}
                            >
                              Delete
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "editor" && (
          <form onSubmit={handleSaveEditor} className="field-stack">
            <div className="form-grid-2">
              <div>
                <label className="field-label" htmlFor="schema-name-input">
                  Schema Name
                </label>
                <input
                  id="schema-name-input"
                  type="text"
                  className="text-input text-input--compact"
                  value={schemaName}
                  onChange={(e) => setSchemaName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label" htmlFor="schema-year-input">
                  Game Year
                </label>
                <input
                  id="schema-year-input"
                  type="number"
                  className="text-input text-input--compact"
                  value={schemaYear}
                  onChange={(e) => setSchemaYear(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div>
                <label className="field-label" htmlFor="schema-event-input">
                  Default Event Code
                </label>
                <input
                  id="schema-event-input"
                  type="text"
                  className="text-input text-input--compact"
                  value={defaultEventCode}
                  onChange={(e) => setDefaultEventCode(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="schema-version-input">
                  Schema Version
                </label>
                <input
                  id="schema-version-input"
                  type="text"
                  className="text-input text-input--compact"
                  value={schemaVersion}
                  onChange={(e) => setSchemaVersion(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div>
                <label className="field-label" htmlFor="schema-matchtype-input">
                  Default Match Type
                </label>
                <select
                  id="schema-matchtype-input"
                  className="select-input text-input--compact"
                  value={defaultMatchType}
                  onChange={(e) => setDefaultMatchType(e.target.value as MatchType)}
                >
                  <option value="qm">Quals (qm)</option>
                  <option value="p">Practice (p)</option>
                  <option value="sf">Playoffs (sf)</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="schema-teamlabel-input">
                  Team Badge (Optional)
                </label>
                <input
                  id="schema-teamlabel-input"
                  type="text"
                  placeholder="e.g. TEAM 122"
                  className="text-input text-input--compact"
                  value={teamLabel}
                  onChange={(e) => setTeamLabel(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="field-label" style={{ marginBottom: 0 }}>
                Match Fields ({draftFields.length})
              </span>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setDraftFields((prev) => [...prev, createBlankDraftField("teleop")])}
              >
                + Add Field
              </button>
            </div>

            <div className="editor-fields-list">
              {draftFields.map((df, idx) => (
                <div key={df.key} className="editor-field-row">
                  <div className="editor-field-row__top">
                    <select
                      aria-label={`Field ${idx + 1} phase`}
                      className="select-input text-input--compact"
                      value={df.phase}
                      onChange={(e) =>
                        updateDraftField(idx, { phase: e.target.value as FieldPhase })
                      }
                    >
                      <option value="auto">AUTO</option>
                      <option value="teleop">TELEOP</option>
                      <option value="endgame">ENDGAME</option>
                    </select>

                    <select
                      aria-label={`Field ${idx + 1} type`}
                      className="select-input text-input--compact"
                      value={df.type}
                      onChange={(e) =>
                        updateDraftField(idx, {
                          type: e.target.value as "counter" | "boolean" | "select",
                        })
                      }
                    >
                      <option value="counter">Counter (+ / -)</option>
                      <option value="boolean">Toggle (Yes / No)</option>
                      <option value="select">Multi-Choice</option>
                    </select>

                    <input
                      aria-label={`Field ${idx + 1} label`}
                      type="text"
                      className="text-input text-input--compact"
                      placeholder="Label"
                      value={df.label}
                      onChange={(e) => updateDraftField(idx, { label: e.target.value })}
                    />

                    <div style={{ display: "flex", gap: 4 }}>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={idx === 0}
                        onClick={() => moveField(idx, -1)}
                        title="Move up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={idx === draftFields.length - 1}
                        onClick={() => moveField(idx, 1)}
                        title="Move down"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={draftFields.length <= 1}
                        onClick={() =>
                          setDraftFields((prev) => prev.filter((_, i) => i !== idx))
                        }
                        title="Delete field"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  {df.type === "counter" && (
                    <div className="editor-field-row__sub">
                      <label>
                        Min
                        <input
                          type="number"
                          className="text-input text-input--compact mono"
                          value={df.min}
                          onChange={(e) =>
                            updateDraftField(idx, { min: Number(e.target.value) || 0 })
                          }
                        />
                      </label>
                      <label>
                        Max (optional)
                        <input
                          type="number"
                          className="text-input text-input--compact mono"
                          placeholder="∞"
                          value={df.max}
                          onChange={(e) => updateDraftField(idx, { max: e.target.value })}
                        />
                      </label>
                      <label>
                        Pts / Unit
                        <input
                          type="number"
                          step="0.5"
                          className="text-input text-input--compact mono"
                          value={df.points}
                          onChange={(e) =>
                            updateDraftField(idx, { points: Number(e.target.value) || 0 })
                          }
                        />
                      </label>
                    </div>
                  )}

                  {df.type === "boolean" && (
                    <div className="editor-field-row__sub">
                      <label>
                        Points When Yes
                        <input
                          type="number"
                          step="0.5"
                          className="text-input text-input--compact mono"
                          value={df.points}
                          onChange={(e) =>
                            updateDraftField(idx, { points: Number(e.target.value) || 0 })
                          }
                        />
                      </label>
                    </div>
                  )}

                  {df.type === "select" && (
                    <div className="editor-field-row__sub">
                      <label style={{ gridColumn: "span 2" }}>
                        Options (comma-separated)
                        <input
                          type="text"
                          className="text-input text-input--compact"
                          value={df.optionsText}
                          onChange={(e) => updateDraftField(idx, { optionsText: e.target.value })}
                        />
                      </label>
                      <label>
                        Points (matching order)
                        <input
                          type="text"
                          className="text-input text-input--compact mono"
                          value={df.optionPointsText}
                          onChange={(e) =>
                            updateDraftField(idx, { optionPointsText: e.target.value })
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {editorError && (
              <p className="error-text" role="alert">
                {editorError}
              </p>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setTab("list")}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn--primary">
                Save Schema
              </button>
            </div>
          </form>
        )}

        {tab === "share" && (
          <div className="field-stack">
            <div className="panel-card">
              <label className="field-label" htmlFor="share-schema-select">
                Share Schema via QR or JSON
              </label>
              <select
                id="share-schema-select"
                className="select-input text-input--compact"
                value={getSchemaId(shareSchema)}
                onChange={(e) => setShareSchemaId(e.target.value)}
              >
                {allSchemas.map((s) => (
                  <option key={getSchemaId(s)} value={getSchemaId(s)}>
                    {getSchemaDisplayName(s)} ({s.fields.length} fields)
                  </option>
                ))}
              </select>

              <div className="qr-stage" style={{ marginTop: 12 }}>
                {!qrTooDense ? (
                  <div className="qr-card">
                    <QRCodeSVG
                      value={shareQrPayload}
                      size={220}
                      bgColor="#ffffff"
                      fgColor="#000000"
                      level="L"
                      marginSize={4}
                    />
                  </div>
                ) : (
                  <p className="error-text">
                    This schema has many fields ({shareQrPayload.length} chars) — use JSON file or
                    copy string below to share cleanly.
                  </p>
                )}

                <div className="qr-actions">
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={handleCopyConfigQr}
                  >
                    {copiedConfigQr ? "Copied Config!" : "Copy Config QR String"}
                  </button>
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => downloadSchemaJson(shareSchema)}
                  >
                    Download .json
                  </button>
                </div>
              </div>
            </div>

            <div className="panel-card field-stack">
              <span className="field-label" style={{ marginBottom: 0 }}>
                Import Schema (JSON / Config QR)
              </span>

              <div>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setScanningConfigQr((v) => !v)}
                >
                  {scanningConfigQr ? "Stop Config QR Camera" : "Scan Config QR with Camera"}
                </button>
              </div>

              {scanningConfigQr && (
                <div className="scanner-viewport" style={{ maxHeight: 240 }}>
                  {cameraError ? (
                    <p style={{ padding: 12, color: "var(--text-secondary)" }}>{cameraError}</p>
                  ) : (
                    <>
                      <video ref={videoRef} className="scanner-video" muted playsInline />
                      <div className="scanner-reticle" aria-hidden="true" />
                    </>
                  )}
                  <canvas ref={canvasRef} style={{ display: "none" }} />
                </div>
              )}

              <div>
                <label className="field-label" htmlFor="schema-json-upload">
                  Upload Schema .json File
                </label>
                <input
                  id="schema-json-upload"
                  type="file"
                  accept=".json,application/json"
                  onChange={handleJsonUpload}
                />
              </div>

              <form onSubmit={handleImportConfigString} className="field-stack">
                <div>
                  <label className="field-label" htmlFor="schema-cfg-paste">
                    Paste Config String (CFG1|... or JSON)
                  </label>
                  <textarea
                    id="schema-cfg-paste"
                    className="notes-input"
                    style={{ minHeight: 64 }}
                    placeholder='CFG1|{"id":"custom","name":"..."}'
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn--secondary">
                  Import Config String
                </button>
              </form>

              {importMessage && (
                <div
                  className={`status-banner ${
                    importMessage.ok ? "status-banner--saved" : "status-banner--error"
                  }`}
                >
                  {importMessage.text}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
