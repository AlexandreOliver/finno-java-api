import type { ReactNode } from 'react';
import { formatBRL } from '../../../shared/lib/format';
import { describeGoal, statusLabel, type GoalProgress, type GoalStatus } from '../model/goal';
import { periodSuffix, remainder } from '../model/goalText';

const tone: Record<GoalStatus, { ring: string; chip: string }> = {
  WITHIN: { ring: 'text-finno-green', chip: 'border-finno-green/40 text-finno-green' },
  REACHED: { ring: 'text-finno-green', chip: 'border-finno-green/40 text-finno-green' },
  ON_TRACK: { ring: 'text-finno-green', chip: 'border-finno-line text-finno-muted' },
  AT_RISK: { ring: 'text-finno-yellow', chip: 'border-finno-yellow/40 text-finno-yellow' },
  BELOW: { ring: 'text-finno-yellow', chip: 'border-finno-yellow/40 text-finno-yellow' },
  EXCEEDED: { ring: 'text-finno-red', chip: 'border-finno-red/40 text-finno-red' },
};

/** Percentual do alvo, de 0 a 100 e arredondado para baixo: 100% só com a meta alcançada, e nunca mais que isso. Sem alvo a atingir, conta como completo. */
function percentOf(cents: number, targetCents: number): number {
  return targetCents > 0 ? Math.min(Math.floor((Math.max(cents, 0) / targetCents) * 100), 100) : 100;
}

/** O lançado em cor cheia e, em seguida, os planejados pendentes em cor clara; acima do alvo, o aro fica cheio. */
function Ring({ goal }: { goal: GoalProgress }) {
  const realized = percentOf(goal.realizedCents, goal.targetCents);
  const total = percentOf(goal.realizedCents + Math.max(goal.pendingCents, 0), goal.targetCents);
  const summary = [
    `${realized}% da meta: ${formatBRL(goal.realizedCents)} de ${formatBRL(goal.targetCents)}`,
    ...(goal.pendingCents > 0 ? [`mais ${formatBRL(goal.pendingCents)} planejado`] : []),
  ].join(', ');
  const arc = { cx: 32, cy: 32, r: 27, fill: 'none', strokeWidth: 7, pathLength: 100 };
  // Cheio, o círculo vai sem tracejado: com ele, sobra um risco na emenda.
  const dash = (value: number) => (value >= 100 ? undefined : `${value} 100`);
  return (
    <div aria-label={summary} className={`relative size-16 ${tone[goal.status].ring}`} role="img" title={summary}>
      <svg aria-hidden="true" className="size-full -rotate-90" viewBox="0 0 64 64">
        <circle {...arc} className="stroke-finno-raised" />
        {total > realized && <circle {...arc} opacity={0.35} stroke="currentColor" strokeDasharray={dash(total)} />}
        {realized > 0 && <circle {...arc} stroke="currentColor" strokeDasharray={dash(realized)} />}
      </svg>
      <span aria-hidden="true" className="num absolute inset-0 grid place-items-center text-xs font-semibold text-finno-ink">
        {realized}%
      </span>
    </div>
  );
}

type GoalRingListProps = {
  goals: GoalProgress[];
  label: string;
  /** Mostra cada meta num card, em até duas colunas, como no Planejamento. */
  cards?: boolean;
  /** Mostra de quantos meses é a reserva, ao lado do valor da meta. */
  reserveMonths?: boolean;
  /** Conteúdo à direita do nome, como o menu de opções. */
  menu?: (goal: GoalProgress) => ReactNode;
};

/**
 * Progresso das metas (ADR 0027), igual em todas as telas: o aro e, abaixo dele, o que falta; ao lado, o
 * nome, o valor da meta e a situação. De onde vem o alvo da poupança e da reserva fica no menu do Planejamento.
 */
export default function GoalRingList({ goals, label, cards = false, reserveMonths = false, menu }: GoalRingListProps) {
  return (
    <ul
      aria-label={label}
      className={cards
        ? 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,max(260px,calc(50%-6px))),1fr))] gap-3'
        : 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-x-8 gap-y-5'}
    >
      {goals.map(goal => {
        const period = periodSuffix(goal);
        const { verb, amountCents } = remainder(goal);
        const months = reserveMonths && goal.type === 'EMERGENCY_RESERVE' ? goal.months : null;
        return (
          <li className={`flex items-start gap-3 ${cards ? 'rounded-lg border border-finno-line bg-finno-field p-3' : ''}`} key={goal.goalId}>
            <div className="flex min-w-24 shrink-0 flex-col items-center text-center">
              <Ring goal={goal} />
              <span className="mt-1.5 text-[11px] leading-tight text-finno-muted">{verb}</span>{' '}
              {amountCents !== null && <span className="num whitespace-nowrap text-xs">{formatBRL(amountCents)}</span>}
            </div>
            <div className="min-w-0 flex-1 pt-1">
              <p className="break-words">
                <span className="font-medium">{describeGoal(goal)}</span>
                {period && <>{' '}<span className="whitespace-nowrap text-xs text-finno-muted">{period}</span></>}
              </p>
              <p className="num mt-0.5 text-xs text-finno-muted">
                <span className="whitespace-nowrap">Meta: {formatBRL(goal.targetCents)}</span>
                {months !== null && <>{' '}<span className="whitespace-nowrap">({months} {months === 1 ? 'mês' : 'meses'})</span></>}
              </p>
              <span className={`mt-1.5 inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] ${tone[goal.status].chip}`}>
                {statusLabel[goal.status]}
              </span>
            </div>
            {menu?.(goal)}
          </li>
        );
      })}
    </ul>
  );
}
