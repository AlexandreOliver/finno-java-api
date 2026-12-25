import { Check as CheckIcon, X } from 'lucide-react';
import type { Check, Criterion } from '../model/analysis';
import { criterionTitle, describeItem } from '../model/analysis';

/** Resultado de cada critério num mês, com o que foi comparado em cada item. */
export default function CheckList({ checks, criteria }: { checks: Check[]; criteria: Criterion[] }) {
  if (checks.length === 0) {
    return <p className="text-xs text-finno-muted">Nenhum critério para avaliar. Crie um no Simulador.</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {checks.map(check => {
        const criterion = criteria.find(item => item.id === check.criterionId);
        const tone = check.passed ? 'text-finno-green' : check.required ? 'text-finno-red' : 'text-finno-yellow';
        return (
          <li className="flex items-start gap-2 text-xs" key={check.criterionId}>
            {check.passed
              ? <CheckIcon aria-hidden="true" className={`mt-px shrink-0 ${tone}`} size={14} />
              : <X aria-hidden="true" className={`mt-px shrink-0 ${tone}`} size={14} />}
            <span className="min-w-0 flex-1">
              <span className="font-medium text-finno-ink">
                {criterionTitle[check.kind]}
                {criterion?.accountLabel ? ` (${criterion.accountLabel})` : ''}
              </span>
              <span className="sr-only">{check.passed ? ': passa' : check.required ? ': falha, obrigatório' : ': falha, desejável'}</span>
              {check.items.length === 0 && <span className="block text-finno-muted">Sem metas valendo neste mês.</span>}
              {check.items.map((item, index) => (
                <span className={`num block ${item.passed ? 'text-finno-muted' : tone}`} key={`${item.label ?? ''}-${index}`}>
                  {item.label ? `${item.label}: ` : ''}{describeItem(check.kind, item)}
                </span>
              ))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
