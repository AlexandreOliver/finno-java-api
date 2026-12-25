import type { ReactNode } from 'react';
import { formatBRL } from '../../../shared/lib/format';
import { describeGoal, statusLabel, type GoalProgress, type GoalStatus } from '../model/goal';

const tone: Record<GoalStatus, { bar: string; chip: string }> = {
  WITHIN: { bar: 'bg-finno-green', chip: 'border-finno-green/40 text-finno-green' },
  REACHED: { bar: 'bg-finno-green', chip: 'border-finno-green/40 text-finno-green' },
  ON_TRACK: { bar: 'bg-finno-green', chip: 'border-finno-line text-finno-muted' },
  AT_RISK: { bar: 'bg-finno-yellow', chip: 'border-finno-yellow/40 text-finno-yellow' },
  BELOW: { bar: 'bg-finno-yellow', chip: 'border-finno-yellow/40 text-finno-yellow' },
  EXCEEDED: { bar: 'bg-finno-red', chip: 'border-finno-red/40 text-finno-red' },
};

/** O que falta ou o que passou, na linguagem de cada tipo de meta. */
function remainder(goal: GoalProgress): string {
  const difference = goal.amountCents - goal.realizedCents;
  if (goal.type === 'SAIDA') {
    return difference >= 0 ? `restam ${formatBRL(difference)}` : `passou ${formatBRL(-difference)}`;
  }
  return difference > 0 ? `faltam ${formatBRL(difference)}` : `passou ${formatBRL(-difference)}`;
}

/**
 * Progresso das metas (ADR 0027): o lançado em cor cheia e os planejados pendentes em cor clara,
 * sobre uma régua que marca o valor da meta.
 */
type GoalProgressListProps = {
  goals: GoalProgress[];
  label: string;
  /** Mostra cada meta num card, como no Planejamento. */
  cards?: boolean;
  /** Conteúdo ao lado da situação, como o menu de opções. */
  menu?: (goal: GoalProgress) => ReactNode;
};

export default function GoalProgressList({ goals, label, cards = false, menu }: GoalProgressListProps) {
  return (
    <ul
      aria-label={label}
      className={`grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] ${cards ? 'gap-3' : 'gap-x-8 gap-y-4'}`}
    >
      {goals.map(goal => {
        const scale = Math.max(goal.amountCents, goal.realizedCents + goal.pendingCents);
        const realized = (Math.min(goal.realizedCents, scale) / scale) * 100;
        const pending = (goal.pendingCents / scale) * 100;
        const target = (goal.amountCents / scale) * 100;
        return (
          <li className={cards ? 'flex flex-col rounded-lg border border-finno-line bg-finno-field p-3' : undefined} key={goal.goalId}>
            <div className="flex items-start gap-1.5">
              {/* O nome quebra de linha; a situação e o menu ficam sempre à direita. */}
              <span className="min-w-0 flex-1 break-words pt-px">
                <span className="font-medium">{describeGoal(goal)}</span>{' '}
                <span className="whitespace-nowrap text-xs text-finno-muted">{goal.period === 'MONTHLY' ? 'no mês' : 'no ano'}</span>
              </span>
              <span className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] ${tone[goal.status].chip}`}>{statusLabel[goal.status]}</span>
              {menu?.(goal)}
            </div>
            <div aria-hidden="true" className="relative mt-1.5 h-2 rounded bg-finno-raised">
              <span className={`absolute inset-y-0 left-0 rounded-l ${tone[goal.status].bar}`} style={{ width: `${realized}%` }} />
              <span
                className={`absolute inset-y-0 opacity-35 ${tone[goal.status].bar}`}
                style={{ left: `${realized}%`, width: `${pending}%` }}
              />
              {target < 100 && <span className="absolute -inset-y-1 w-0.5 bg-finno-ink/70" style={{ left: `${target}%` }} />}
            </div>
            <div className="num mt-1 flex flex-wrap gap-x-3 text-xs text-finno-muted">
              <span><span className="text-finno-ink">{formatBRL(goal.realizedCents)}</span> de {formatBRL(goal.amountCents)}</span>
              <span>{remainder(goal)}</span>
              {goal.pendingCents > 0 && <span>+ {formatBRL(goal.pendingCents)} planejado</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
