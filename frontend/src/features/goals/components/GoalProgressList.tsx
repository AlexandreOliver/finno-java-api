import type { ReactNode } from 'react';
import { formatBRL, formatShortMonth } from '../../../shared/lib/format';
import { describeGoal, isMinimum, statusLabel, type GoalProgress, type GoalStatus } from '../model/goal';

const tone: Record<GoalStatus, { bar: string; chip: string }> = {
  WITHIN: { bar: 'bg-finno-green', chip: 'border-finno-green/40 text-finno-green' },
  REACHED: { bar: 'bg-finno-green', chip: 'border-finno-green/40 text-finno-green' },
  ON_TRACK: { bar: 'bg-finno-green', chip: 'border-finno-line text-finno-muted' },
  AT_RISK: { bar: 'bg-finno-yellow', chip: 'border-finno-yellow/40 text-finno-yellow' },
  BELOW: { bar: 'bg-finno-yellow', chip: 'border-finno-yellow/40 text-finno-yellow' },
  EXCEEDED: { bar: 'bg-finno-red', chip: 'border-finno-red/40 text-finno-red' },
};

/** O que falta ou o que passou, na linguagem de cada tipo de meta; `null` num mínimo atingido na conta exata. */
function remainder(goal: GoalProgress): string | null {
  const difference = goal.targetCents - goal.realizedCents;
  if (!isMinimum(goal.type)) {
    return difference >= 0 ? `restam ${formatBRL(difference)}` : `passou ${formatBRL(-difference)}`;
  }
  if (difference === 0) {
    return null;
  }
  return difference > 0 ? `faltam ${formatBRL(difference)}` : `passou ${formatBRL(-difference)}`;
}

/** De onde vem o alvo calculado, e o que a meta mede quando não há contas de reserva (ADR 0030). `reserveMonths` inclui de quantos meses é a reserva. */
function details(goal: GoalProgress, reserveMonths: boolean): string[] {
  const lines: string[] = [];
  if (goal.type === 'SAVINGS') {
    if (goal.percent !== null && goal.baseCents !== null) {
      lines.push(`${goal.percent}% de ${formatBRL(goal.baseCents)} ${goal.categoryLabel ? `de ${goal.categoryLabel}` : 'de receitas'}`);
    }
    if (!goal.usesReserveAccounts) {
      lines.push('sem contas de reserva: conta a sobra do mês');
    } else if (goal.reserveComplete) {
      lines.push('reserva completa: conta também o que vai para investimentos fora do disponível');
    }
  }
  if (goal.type === 'EMERGENCY_RESERVE') {
    if (reserveMonths && goal.months !== null && goal.baseCents !== null) {
      lines.push(`${goal.months} × gasto médio de ${formatBRL(goal.baseCents)}`);
    }
    if (goal.reserveComplete) {
      lines.push('reserva completa: o que você guardar agora pode ir para um investimento');
    }
    if (goal.estimatedCompletion) {
      lines.push(`no ritmo atual, completa em ${formatShortMonth(goal.estimatedCompletion)}/${goal.estimatedCompletion.slice(0, 4)}`);
    }
    if (!goal.usesReserveAccounts) {
      lines.push('sem contas de reserva: usa o patrimônio total');
    }
  }
  return lines;
}

/** "no mês", "no ano"; a reserva é um saldo, sem período. */
function periodSuffix(goal: GoalProgress): string {
  if (goal.type === 'EMERGENCY_RESERVE') {
    return '';
  }
  return goal.period === 'MONTHLY' ? 'no mês' : 'no ano';
}

/**
 * Progresso das metas (ADR 0027): o lançado em cor cheia e os planejados pendentes em cor clara,
 * sobre uma régua que marca o valor da meta.
 */
type GoalProgressListProps = {
  goals: GoalProgress[];
  label: string;
  /** Mostra cada meta num card, em duas colunas (uma no celular), e de quantos meses é a reserva, como no Planejamento. */
  cards?: boolean;
  /** Omite o "no mês" das metas mensais; "no ano" fica, para distinguir as anuais. */
  hideMonthly?: boolean;
  /** Conteúdo ao lado da situação, como o menu de opções. */
  menu?: (goal: GoalProgress) => ReactNode;
};

export default function GoalProgressList({ goals, label, cards = false, hideMonthly = false, menu }: GoalProgressListProps) {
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
        const extra = details(goal, cards);
        const rest = remainder(goal);
        const period = hideMonthly && goal.period === 'MONTHLY' ? '' : periodSuffix(goal);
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
