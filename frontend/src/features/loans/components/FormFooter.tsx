type FormFooterProps = { error: string; label: string; submitting: boolean; onCancel: () => void };

/** Erro e botões no pé dos formulários de empréstimo e de reembolso. */
export default function FormFooter({ error, label, submitting, onCancel }: FormFooterProps) {
  return (
    <>
      {error && <p className="text-xs text-finno-red" role="alert">{error}</p>}
      <div className="mt-auto flex gap-2 pt-2">
        <button
          className="h-11 flex-1 rounded-lg border border-finno-line text-finno-ink hover:bg-finno-raised disabled:opacity-60"
          disabled={submitting}
          onClick={onCancel}
          type="button"
        >
          Cancelar
        </button>
        <button
          className="h-11 flex-[2] rounded-lg bg-finno-green font-bold text-finno-green-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={submitting}
          type="submit"
        >
          {submitting ? 'Salvando...' : label}
        </button>
      </div>
    </>
  );
}
