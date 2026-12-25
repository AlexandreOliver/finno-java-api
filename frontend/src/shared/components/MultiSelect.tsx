import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

type MultiSelectProps = {
  /** Nome do filtro para leitores de tela. */
  label: string;
  /** Texto sem nada escolhido, como "Todas as contas"; também é a opção que limpa a escolha. */
  allLabel: string;
  /** Resumo com mais de uma opção escolhida, como "2 contas". */
  countLabel: (count: number) => string;
  options: { value: string; label: string }[];
  values: string[];
  onChange: (values: string[]) => void;
};

/**
 * Filtro com a aparência de um `select` que aceita várias opções (ADR 0032). A lista fica aberta
 * enquanto se marca; fecha com Esc, clicando fora ou quando o foco sai dela.
 */
export default function MultiSelect({ label, allLabel, countLabel, options, values, onChange }: MultiSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const chosen = options.filter(option => values.includes(option.value));
  const summary = values.length === 0 ? allLabel : chosen.length === 1 && values.length === 1 ? chosen[0].label : countLabel(values.length);
  const optionRow = 'flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 hover:bg-finno-raised';

  useEffect(() => {
    if (!open) {
      return;
    }
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        aria-expanded={open}
        aria-label={`${label}: ${summary}`}
        className="field inline-flex h-10 w-auto max-w-56 items-center gap-2 text-[13px]"
        onClick={() => setOpen(current => !current)}
        ref={buttonRef}
        type="button"
      >
        <span className="truncate">{summary}</span>
        <ChevronDown aria-hidden="true" className="shrink-0" size={14} />
      </button>
      {open && (
        <div
          aria-label={label}
          className="absolute left-0 top-full z-20 mt-1 max-h-72 w-max min-w-full max-w-64 overflow-y-auto rounded-lg border border-finno-line bg-finno-panel p-1 text-[13px] shadow-xl shadow-black/40"
          role="group"
        >
          <label className={optionRow}>
            <input checked={values.length === 0} className="size-4 shrink-0 accent-finno-green" onChange={() => onChange([])} type="checkbox" />
            <span>{allLabel}</span>
          </label>
          {options.map(option => (
            <label className={optionRow} key={option.value}>
              <input
                checked={values.includes(option.value)}
                className="size-4 shrink-0 accent-finno-green"
                onChange={event => onChange(event.target.checked
                  ? [...values, option.value]
                  : values.filter(value => value !== option.value))}
                type="checkbox"
              />
              <span className="min-w-0 truncate">{option.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
