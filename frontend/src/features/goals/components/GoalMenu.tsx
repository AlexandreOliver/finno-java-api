import { useEffect, useRef, type ReactNode } from 'react';
import { EllipsisVertical } from 'lucide-react';

type GoalMenuProps = {
  /** Nome da meta, para os rótulos acessíveis. */
  label: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  children: ReactNode;
};

/**
 * Botão "⋮" de uma meta e o painel que ele abre, com a vigência e as ações. Fecha ao clicar fora
 * ou com Esc.
 */
export default function GoalMenu({ label, open, onToggle, onClose, children }: GoalMenuProps) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    function onPointerDown(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onClose();
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  return (
    <span className="relative -my-0.5 -mr-1.5 shrink-0" ref={ref}>
      <button
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Opções da meta ${label}`}
        className={`grid size-7 place-items-center rounded-md text-finno-muted hover:bg-finno-raised hover:text-finno-ink ${open ? 'bg-finno-raised text-finno-ink' : ''}`}
        onClick={onToggle}
        type="button"
      >
        <EllipsisVertical aria-hidden="true" size={16} />
      </button>
      {open && (
        <div
          aria-label={`Opções da meta ${label}`}
          className="absolute right-0 top-full z-20 mt-1 flex w-64 max-w-[calc(100vw-3rem)] flex-col gap-1 rounded-lg border border-finno-line bg-finno-panel p-2 shadow-xl shadow-black/40"
          role="group"
        >
          {children}
        </div>
      )}
    </span>
  );
}
