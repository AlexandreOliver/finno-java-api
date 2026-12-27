import type { ReactNode } from 'react';
import { formatBRL } from '../../../shared/lib/format';
import { describeGoal, statusLabel, type GoalProgress, type GoalStatus } from '../model/goal';
import { details, periodSuffix, remainder } from '../model/goalText';

const tone: Record<GoalStatus, { bar: string; chip: string }> = {
  WITHIN: { bar: 'bg-finno-green', chip: 'border-finno-green/40 text-finno-green' },
  REACHED: { bar: 'bg-finno-green', chip: 'border-finno-green/40 text-finno-green' },
  ON_TRACK: { bar: 'bg-finno-green', chip: 'border-finno-line text-finno-muted' },
  AT_RISK: { bar: 'bg-finno-yellow', chip: 'border-finno-yellow/40 text-finno-yellow' },
  BELOW: { bar: 'bg-finno-yellow', chip: 'border-finno-yellow/40 text-finno-yellow' },
  EXCEEDED: { bar: 'bg-finno-red', chip: 'border-finno-red/40 text-finno-red' },
};

/**
 * Progresso das metas (ADR 0027): o lançado em cor cheia e os planejados pendentes em cor clara,
 * sobre uma régua que marca o valor da meta.
 */
type GoalProgressListProps = {
  goals: GoalProgress[];
  label: string;
  /** Mostra cada meta num card, em duas colunas (uma no celular), como no Planejamento. */
  cards?: boolean;
  /** Conteúdo ao lado da situação, como o menu de opções. */
  menu?: (goal: GoalProgress) => ReactNode;
};

export default function GoalProgressList({ goals, label, cards = false, menu }: GoalProgressListProps) {
  return (
    <ul
      aria-label={label}
      className={cards ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-x-8 gap-y-4'}
    >
      {goals.map(goal => {
        // A sobra do mês e a reserva podem ser negativas: a barra começa em zero.
        const realizedCents = Math.max(goal.realizedCents, 0);
        const pendingCents = Math.max(goal.pendingCents, 0);
        const scale = Math.max(goal.targetCents, realizedCents + pendingCents, 1);
        const realized = (Math.min(realizedCents, scale) / scale) * 100;
        const pending = (pendingCents / scale) * 100;
        const target = (goal.targetCents / scale) * 100;
        const extra = details(goal);
        const rest = remainder(goal);
        const period = periodSuffix(goal);
        return (
          <li className={cards ? 'flex flex-col rounded-lg border border-finno-line bg-finno-field p-3' : undefined} key={goal.goalId}>
            <div className="flex items-start gap-1.5">
              {/* O nome quebra de linha; a situação e o menu ficam sempre à direita. */}
              <span className="min-w-0 flex-1 break-words pt-px">
                <span className="font-medium">{describeGoal(goal)}</span>
                {period && <>{' '}<span className="whitespace-nowrap text-xs text-finno-muted">{period}</span></>}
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
              <span><span className="text-finno-ink">{formatBRL(goal.realizedCents)}</span> de {formatBRL(goal.targetCents)}</span>
              {rest && <span>{rest}</span>}
              {goal.pendingCents > 0 && <span>+ {formatBRL(goal.pendingCents)} planejado</span>}
            </div>
            {extra.length > 0 && <p className="mt-0.5 text-[11px] text-finno-muted">{extra.join(' · ')}</p>}
          </li>
        );
      })}
    </ul>
  );
}
