import { Check, PiggyBank, X } from 'lucide-react';
import { checkTitle, describeCheck, weighs, type GoalCheck } from '../model/analysis';

/**
 * As metas de um mês da projeção (ADR 0038), com o previsto e o alvo de cada uma. A reserva incompleta
 * aparece sem cor de erro: ela é formada aos poucos.
 */
export default function GoalCheckList({ goals }: { goals: GoalCheck[] }) {
  if (goals.length === 0) {
    return <p className="text-xs text-finno-muted">Nenhuma meta vale neste mês. Crie uma no Planejamento.</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {goals.map((goal, index) => {
        const building = !goal.met && !weighs(goal);
        const Icon = goal.met ? Check : building ? PiggyBank : X;
        const tone = goal.met ? 'text-finno-green' : building ? 'text-finno-muted' : 'text-finno-yellow';
        return (
          <li className="flex items-start gap-2 text-xs" key={`${goal.type}-${goal.goalId ?? ''}-${index}`}>
            <Icon aria-hidden="true" className={`mt-px shrink-0 ${tone}`} size={14} />
            <span className="min-w-0 flex-1">
              <span className="font-medium text-finno-ink">{checkTitle(goal)}</span>
              <span className="sr-only">{goal.met ? ': cumprida' : building ? ': em formação' : ': não cumprida'}</span>
              <span className={`num block ${goal.met ? 'text-finno-muted' : tone}`}>{describeCheck(goal)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
