import { useEffect, useRef, useState } from 'react';
import { EllipsisVertical, Pencil, Trash2, type LucideIcon } from 'lucide-react';

export type MovementAction = { label: string; icon: LucideIcon; onClick: () => void };

type MovementMenuProps = {
  /** Nome do lançamento, para os rótulos acessíveis. */
  name: string;
  /** Uma parcela: a exclusão vale para a compra inteira (ADR 0025). */
  installment: boolean;
  disabled?: boolean;
  /** Ausente em transferências, que não são editadas. */
  onEdit?: () => void;
  /** Outras ações, entre editar e excluir, como o reembolso (ADR 0042). */
  extra?: MovementAction[];
  onDelete: () => void;
};

/** Altura máxima do menu, para decidir se ele abre para baixo ou para cima. */
const MENU_HEIGHT = 180;

/**
 * Botão "⋮" de uma linha e o menu com editar e excluir, que pede confirmação ali mesmo (ADR 0032).
 * O menu usa posição fixa porque a tabela rola na horizontal e o cortaria; por isso fecha ao rolar.
 * Fecha também com Esc, clicando fora ou quando o foco sai dele.
 */
export default function MovementMenu({ name, installment, disabled, onEdit, extra = [], onDelete }: MovementMenuProps) {
  const [position, setPosition] = useState<{ right: number; top?: number; bottom?: number } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = position !== null;

  function close() {
    setPosition(null);
    setConfirming(false);
  }

  function toggle() {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (open || !rect) {
      close();
      return;
    }
    const right = document.documentElement.clientWidth - rect.right;
    setPosition(rect.bottom + MENU_HEIGHT > window.innerHeight
      ? { right, bottom: window.innerHeight - rect.top + 4 }
      : { right, top: rect.bottom + 4 });
  }

  /** Devolve o foco ao "⋮" antes de agir: o item clicado deixa de existir. */
  function run(action: () => void) {
    buttonRef.current?.focus({ preventScroll: true });
    close();
    action();
  }

  // Ao abrir e ao pedir confirmação, o foco vai para a primeira opção.
  useEffect(() => {
    if (open) {
      menuRef.current?.querySelector('button')?.focus({ preventScroll: true });
    }
  }, [open, confirming]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        close();
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        buttonRef.current?.focus({ preventScroll: true });
        close();
      }
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const item = 'flex h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-left hover:bg-finno-raised';

  return (
    <span className="inline-block" ref={rootRef}>
      <button
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Opções de ${name}`}
        className={`grid size-9 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink disabled:opacity-50 ${open ? 'bg-finno-raised text-finno-ink' : ''}`}
        disabled={disabled}
        onClick={toggle}
        ref={buttonRef}
        type="button"
      >
        <EllipsisVertical aria-hidden="true" size={16} />
      </button>
      {position && (
        <div
          aria-label={`Opções de ${name}`}
          className="fixed z-20 w-52 whitespace-normal rounded-lg border border-finno-line bg-finno-panel p-1 text-left text-[13px] shadow-xl shadow-black/40"
          ref={menuRef}
          role="group"
          style={position}
        >
          {confirming ? (
            <>
              <p className="px-2.5 py-2 text-xs text-finno-muted">
                {installment ? 'Exclui a compra inteira, com todas as parcelas.' : 'Excluir este lançamento?'} Não dá para desfazer.
              </p>
              <div className="flex gap-1">
                <button
                  className="h-9 flex-1 rounded-md text-xs text-finno-muted hover:text-finno-ink"
                  onClick={() => run(() => undefined)}
                  type="button"
                >
                  Cancelar
                </button>
                <button
                  aria-label={`Confirmar exclusão de ${name}`}
                  className="h-9 flex-1 rounded-md bg-finno-red/15 text-xs font-semibold text-finno-red hover:bg-finno-red/25"
                  onClick={() => run(onDelete)}
                  type="button"
                >
                  Excluir
                </button>
              </div>
            </>
          ) : (
            <>
              {onEdit && (
                <button aria-label={`Editar ${name}`} className={item} onClick={() => run(onEdit)} type="button">
                  <Pencil aria-hidden="true" size={15} />
                  Editar
                </button>
              )}
              {extra.map(({ label, icon: Icon, onClick }) => (
                <button aria-label={`${label}: ${name}`} className={item} key={label} onClick={() => run(onClick)} type="button">
                  <Icon aria-hidden="true" size={15} />
                  {label}
                </button>
              ))}
              <button aria-label={`Excluir ${name}`} className={`${item} text-finno-red`} onClick={() => setConfirming(true)} type="button">
                <Trash2 aria-hidden="true" size={15} />
                Excluir
              </button>
            </>
          )}
        </div>
      )}
    </span>
  );
}
