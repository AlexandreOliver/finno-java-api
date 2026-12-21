/** Aviso de carregamento discreto, anunciado a leitores de tela. */
export function LoadingNote({ children = 'Carregando...' }: { children?: string }) {
  return <p className="text-sm text-finno-muted" role="status">{children}</p>;
}

/** Erro de carga com um botão para tentar de novo. */
export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[10px] border border-finno-red/40 bg-finno-red/10 px-3 py-2 text-sm" role="alert">
      <span className="text-finno-red">{message}</span>
      {onRetry && (
        <button className="font-semibold text-finno-ink underline-offset-2 hover:underline" onClick={onRetry} type="button">
          Tentar de novo
        </button>
      )}
    </div>
  );
}
