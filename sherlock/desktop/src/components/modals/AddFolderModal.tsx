import { useEffect, useRef, useState } from "react";
import ModalOverlay from "./ModalOverlay";
import "./shared-modal.css";
import "./RenameModal.css";
import "./AddFolderModal.css";

type Props = {
  onBrowse: () => Promise<string | null>;
  onConfirm: (folderPath: string) => Promise<string | null>;
  onCancel: () => void;
};

export default function AddFolderModal({ onBrowse, onConfirm, onCancel }: Props) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  async function handleBrowse() {
    if (submitting) return;
    const picked = await onBrowse();
    if (picked) {
      setValue(picked);
      setError(null);
      inputRef.current?.focus();
    }
  }

  async function handleSubmit() {
    if (submitting) return;
    const trimmed = value.trim();
    if (!trimmed) {
      setError("Folder path cannot be empty");
      return;
    }
    setSubmitting(true);
    setError(null);
    const err = await onConfirm(trimmed);
    setSubmitting(false);
    if (err) {
      setError(err);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      void handleSubmit();
    }
  }

  return (
    <ModalOverlay onBackdropClick={submitting ? undefined : onCancel}>
      <div className="modal-base rename-modal add-folder-modal" onClick={(e) => e.stopPropagation()}>
        <h3>Add Folder to Scan</h3>
        <div className="add-folder-input-row">
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            onKeyDown={handleKeyDown}
            placeholder="/path/to/folder or ~/Pictures/Photos Library.photoslibrary/originals"
            aria-label="Folder path"
            disabled={submitting}
          />
          <button
            type="button"
            className="add-folder-browse-btn"
            onClick={() => void handleBrowse()}
            disabled={submitting}
          >
            Browse...
          </button>
        </div>
        <p className="add-folder-hint">
          Type or paste any folder path (supports <code>~</code>), or click Browse. On macOS,
          Photos libraries can be entered directly (for example{" "}
          <code>~/Pictures/Photos Library.photoslibrary/originals</code>).
        </p>
        {error && (
          <p className="rename-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" onClick={onCancel} disabled={submitting}>
            Cancel
          </button>
          <button type="button" onClick={() => void handleSubmit()} disabled={submitting}>
            {submitting ? "Starting..." : "Scan Folder"}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}
