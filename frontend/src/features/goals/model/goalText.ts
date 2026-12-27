import { formatBRL, formatShortMonth } from '../../../shared/lib/format';
import { isMinimum, type GoalProgress } from './goal';

/** O que falta, resta ou passou, na linguagem de cada tipo de meta; um mínimo atingido na conta exata fica "cumprida", sem valor. */
export function remainder(goal: GoalProgress): { verb: string; amountCents: number | null } {
  const difference = goal.targetCents - goal.realizedCents;
  if (difference < 0) {
    return { verb: 'passou', amountCents: -difference };
  }
  if (!isMinimum(goal.type)) {
    return { verb: 'restam', amountCents: difference };
  }
  return difference === 0 ? { verb: 'cumprida', amountCents: null } : { verb: 'faltam', amountCents: difference };
}

/** De onde vem o alvo calculado, e o que a meta mede quando não há contas de reserva (ADR 0030). */
export function details(goal: GoalProgress): string[] {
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
    if (goal.months !== null && goal.baseCents !== null) {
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

/** "no ano" numa meta anual; uma mensal, o comum, não diz o período. */
export function periodSuffix(goal: GoalProgress): string {
  return goal.type !== 'EMERGENCY_RESERVE' && goal.period === 'YEARLY' ? 'no ano' : '';
}
