import { formatMultiplier } from '../../../shared/lib/format';
import type { TransactionType } from '../../finance/model';

/** Resposta de `GET /api/v1/statistics/categories` (ADR 0031). */
export interface CategoryStatistics {
  year: number;
  type: TransactionType;
  /** Mês de hoje, como "2026-12": os anteriores estão completos. */
  currentMonth: string;
  /** Mês da conta aberta primeiro; as médias ignoram os meses antes dele. */
  firstMonth: string | null;
  categories: { categoryId: string; categoryLabel: string; months: number[] }[];
}

/** Mês ou ano inteiro. */
export type PeriodMode = 'MONTH' | 'YEAR';

/** Uma média e quantos meses entraram nela; `null` sem nenhum mês completo. */
export type Average = { cents: number; months: number } | null;

/** Quantos meses entram na média principal, a mesma da meta de reserva (ADR 0030). */
export const AVERAGE_MONTHS = 6;

/** Posição de "2026-03" na série de 24 meses que começa em janeiro de `year - 1`. */
export function indexOf(stats: Pick<CategoryStatistics, 'year'>, yearMonth: string): number {
  const [y, m] = yearMonth.split('-').map(Number);
  return (y - (stats.year - 1)) * 12 + (m - 1);
}

/** "2026-03" da posição na série. */
export function monthAt(stats: Pick<CategoryStatistics, 'year'>, index: number): string {
  const y = stats.year - 1 + Math.floor(index / 12);
  return `${y}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/**
 * Média dos `span` meses antes da posição `before`: só meses completos (antes do mês de hoje) e
 * a partir da primeira conta. Meses fora da série não entram.
 */
export function averageBefore(stats: CategoryStatistics, series: number[], before: number, span = AVERAGE_MONTHS): Average {
  let total = 0;
  let counted = 0;
  for (let index = before - span; index < before; index++) {
    if (index < 0 || index >= series.length) {
      continue;
    }
    const month = monthAt(stats, index);
    if (month >= stats.currentMonth || (stats.firstMonth !== null && month < stats.firstMonth)) {
      continue;
    }
    total += series[index];
    counted++;
  }
  return counted === 0 ? null : { cents: Math.round(total / counted), months: counted };
}

/** Meses do ano pedido que já começaram e vêm depois da primeira conta: o divisor da média mensal do ano. */
export function elapsedMonths(stats: CategoryStatistics): number {
  let counted = 0;
  for (let index = 12; index < 24; index++) {
    const month = monthAt(stats, index);
    if (month <= stats.currentMonth && (stats.firstMonth === null || month >= stats.firstMonth)) {
      counted++;
    }
  }
  return counted;
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
export const yearTotal = (series: number[]) => sum(series.slice(12, 24));
export const previousYearTotal = (series: number[]) => sum(series.slice(0, 12));

/** Uma linha do ranking: o valor do período e com o que ele é comparado. */
export interface RankingRow {
  id: string;
  label: string;
  color: string;
  /** Marcada pelo usuário como essencial (ADR 0040). */
  essential: boolean;
  /** Série de 24 meses; zeros numa categoria sem lançamentos. */
  series: number[];
  valueCents: number;
  /** Média dos 6 meses anteriores (mês) ou total do ano anterior (ano); `null` sem base. */
  baselineCents: number | null;
}

/**
 * Todas as categorias do tipo, com o valor do período (o mês escolhido, ou o ano inteiro) e a
 * base de comparação, da maior para a menor. Categorias sem lançamentos entram com zero.
 */
export function buildRanking(
  stats: CategoryStatistics,
  categories: { id: string; label: string; color: string; essential: boolean }[],
  mode: PeriodMode,
  month: string,
): RankingRow[] {
  const byId = new Map(stats.categories.map(item => [item.categoryId, item.months]));
  const index = indexOf(stats, month);
  return categories
    .map(category => {
      const series = byId.get(category.id) ?? new Array<number>(24).fill(0);
      const average = averageBefore(stats, series, index);
      return {
        id: category.id,
        label: category.label,
        color: category.color,
        essential: category.essential,
        series,
        valueCents: mode === 'MONTH' ? series[index] : yearTotal(series),
        baselineCents: mode === 'MONTH' ? average?.cents ?? null : previousYearTotal(series),
      };
    })
    .sort((a, b) => b.valueCents - a.valueCents || a.label.localeCompare(b.label, 'pt-BR'));
}

/** Variação relativa: "+18%", "−5%" ou, acima de 100%, "+2x" (ADR 0033); `null` sem base de comparação. */
export function changeText(value: number, baseline: number | null): string | null {
  if (baseline === null || baseline === 0) {
    return null;
  }
  const change = (value - baseline) / baseline;
  const percent = Math.round(change * 100);
  return formatMultiplier(change) ?? `${percent < 0 ? '−' : '+'}${Math.abs(percent)}%`;
}

/**
 * Se a variação é ruim (gastar mais, receber menos), boa ou pequena demais para destacar (menos de 5%).
 */
export function changeTone(type: TransactionType, value: number, baseline: number | null): 'bad' | 'good' | 'neutral' {
  if (baseline === null || baseline === 0 || Math.abs(value - baseline) / baseline < 0.05) {
    return 'neutral';
  }
  const up = value > baseline;
  return (type === 'SAIDA') === up ? 'bad' : 'good';
}
