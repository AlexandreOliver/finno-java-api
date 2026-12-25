import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

type SidePanelProps = {
  title: string;
  /** Uma linha de explicação abaixo do título. */
  description?: string;
  onClose: () => void;
  children: ReactNode;
};

const FOCUSABLE = 'input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])';

/**
 * Painel que entra pela direita, por cima da tela, para formulários (ADR 0022). Fecha com Esc,
 * com o botão de fechar ou clicando fora. Ao abrir, leva o foco ao primeiro campo; ao fechar,
 * devolve o foco a quem o abriu. O Tab fica preso dentro do painel enquanto ele está aberto.
 */
export default function SidePanel({ title, description, onClose, children }: SidePanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    const firstField = panel?.querySelector<HTMLElement>('input, select, textarea');
    (firstField ?? panel)?.focus();

    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) {
        return;
      }
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(item => !item.hasAttribute('disabled'));
      if (items.length === 0) {
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      opener?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40">
      <div aria-hidden="true" className="absolute inset-0 bg-[rgba(5,8,7,0.62)]" data-testid="side-panel-backdrop" onClick={onClose} />
      <div
        aria-labelledby="side-panel-title"
        aria-modal="true"
        className="absolute inset-y-0 right-0 flex w-full max-w-[420px] flex-col gap-3 overflow-y-auto border-l border-finno-line bg-finno-panel p-5 shadow-[-24px_0_48px_rgba(0,0,0,0.4)] outline-none"
        ref={panelRef}
        role="dialog"
        tabIndex={-1}
      >
        <div className="flex items-center gap-3">
          <h2 className="text-[17px] font-semibold" id="side-panel-title">{title}</h2>
          <button
            aria-label="Fechar"
            className="ml-auto grid size-9 place-items-center rounded-lg bg-finno-raised text-finno-muted hover:text-finno-ink"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>
        {description && <p className="text-xs text-finno-muted">{description}</p>}
        {children}
      </div>
    </div>
  );
}
