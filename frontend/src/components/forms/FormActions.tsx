interface FormActionsProps {
  /** What went wrong, when it isn't about one field. */
  error: string | null;
  saveLabel: string;
  saving: boolean;
  onCancel: () => void;
}

/** The end of every form: any message about the whole form, then Cancel and the save button. */
export function FormActions({ error, saveLabel, saving, onCancel }: FormActionsProps) {
  return (
    <>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dlg-actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saveLabel}
        </button>
      </div>
    </>
  );
}
