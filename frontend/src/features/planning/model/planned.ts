import type { AccountType } from '../../accounts/model/account';
import type { TransactionType } from '../../transactions/model/transaction';

/** Uma vez, todo mês ou todo ano (ADR 0026). */
export type PlannedFrequency = 'ONCE' | 'MONTHLY' | 'YEARLY';

/** Uma receita ou despesa planejada: uma expectativa, que não muda saldo nenhum. */
export interface PlannedItem {
  id: string;
  description: string;
  type: TransactionType;
  /** Valor previsto em centavos; numa compra parcelada, o total. */
  amountCents: number;
  accountId: string;
  accountLabel: string;
  accountType: AccountType;
  categoryId: string;
  categoryLabel: string;
  frequency: PlannedFrequency;
  /** Data da única ocorrência, ou da primeira, como "2027-01-05". */
  startsOn: string;
  /** Última data possível de uma que se repete; `null` quando não tem fim. */
  endsOn: string | null;
  installments: number;
  /**
   * Se as ocorrências entre a data de início e o dia do cadastro aparecem (lançamento retroativo);
   * `false` quando o planejado conta só a partir do cadastro.
   */
  includePast: boolean;
}

export interface SavePlannedItemInput {
  description: string;
  type: TransactionType;
  amountCents: number;
  accountId: string;
  categoryId: string;
  frequency: PlannedFrequency;
  startsOn: string;
  endsOn: string | null;
  installments: number;
  includePast: boolean;
}

/** O que se fez com uma ocorrência: nada ainda, lançada ou pulada. */
export type OccurrenceStatus = 'PENDING' | 'REALIZED' | 'SKIPPED';

/** Uma ocorrência de um planejado numa data, com os dados para lançá-la. */
export interface PlannedOccurrence {
  plannedItemId: string;
  dueOn: string;
  description: string;
  type: TransactionType;
  amountCents: number;
  accountId: string;
  accountLabel: string;
  accountType: AccountType;
  categoryId: string;
  categoryLabel: string;
  frequency: PlannedFrequency;
  installments: number;
  status: OccurrenceStatus;
  /** Pendente com data anterior a hoje. */
  overdue: boolean;
  movementId: string | null;
  /** Valor do lançamento criado, que pode diferir do previsto. */
  realizedAmountCents: number | null;
}

/** "2027-01-05" → "05/01". */
function dayMonth(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${day}/${month}`;
}

/** Texto da frequência: "Todo dia 5", "Todo ano em 15/03" ou "Uma vez em 20/01/2027". */
export function describeFrequency(item: Pick<PlannedItem, 'frequency' | 'startsOn' | 'endsOn'>): string {
  const [year, month, day] = item.startsOn.split('-');
  const until = item.endsOn ? `, até ${item.endsOn.split('-').reverse().join('/')}` : '';
  switch (item.frequency) {
    case 'ONCE':
      return `Uma vez em ${day}/${month}/${year}`;
    case 'MONTHLY':
      return `Todo dia ${Number(day)}${until}`;
    case 'YEARLY':
      return `Todo ano em ${dayMonth(item.startsOn)}${until}`;
  }
}

/** Totais planejados de um mês, em centavos. */
export interface PlannedMonth {
  month: string;
  revenueCents: number;
  expenseCents: number;
}

/** Soma o valor planejado de um tipo. As puladas não contam; as lançadas contam pelo previsto. */
export function sumPlanned(occurrences: PlannedOccurrence[], type: TransactionType): number {
  return occurrences
    .filter(occurrence => occurrence.type === type && occurrence.status !== 'SKIPPED')
    .reduce((sum, occurrence) => sum + occurrence.amountCents, 0);
}
