import { useState, type ChangeEvent, type FormEvent } from "react";

interface ManualImportBoxProps {
  onImportWire: (raw: string) => void;
  onImportJson: (jsonText: string) => void;
}

export function ManualImportBox({ onImportWire, onImportJson }: ManualImportBoxProps) {
  const [wireInput, setWireInput] = useState("");

  function handleWireSubmit(e: FormEvent) {
    e.preventDefault();
    if (!wireInput.trim()) return;
    onImportWire(wireInput);
    setWireInput("");
  }

  function handleJsonFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  return (
    <details className="settings-details">
      <summary>Manual QR Paste / JSON Backup Import</summary>
      <div className="settings-details__body field-stack">
        <form onSubmit={handleWireSubmit} className="field-stack">
          <div>
            <label className="field-label" htmlFor="manual-qr-paste">
              Paste QR Wire String
            </label>
            <input
              id="manual-qr-paste"
              type="text"
              className="text-input"
              placeholder="v1|2027va_qm14_122|Alex|14|122|R|..."
              value={wireInput}
              onChange={(e) => setWireInput(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn--secondary">
            Import QR String
          </button>
        </form>

        <div>
          <label className="field-label" htmlFor="json-backup-upload">
            Restore JSON Backup
          </label>
          <input
            id="json-backup-upload"
            type="file"
            accept=".json,application/json"
            onChange={handleJsonFile}
          />
        </div>
      </div>
    </details>
  );
}
