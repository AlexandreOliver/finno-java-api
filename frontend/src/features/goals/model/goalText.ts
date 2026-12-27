import { formatBRL, formatShortMonth } from '../../../shared/lib/format';
import { isMinimum, type GoalProgress } from './goal';

/** O que falta ou o que passou, na linguagem de cada tipo de meta; `null` num mínimo atingido na conta exata. */
export function remainder(goal: GoalProgress): string | null {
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
export function details(goal: GoalProgress, reserveMonths = true): string[] {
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
export function periodSuffix(goal: GoalProgress): string {
  if (goal.type === 'EMERGENCY_RESERVE') {
    return '';
  }
  return goal.period === 'MONTHLY' ? 'no mês' : 'no ano';
}
