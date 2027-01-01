/*
 * Tipos que as telas usam. Contas, movimentações e transferências seguem o contrato da
 * API (ADRs 0008 a 0015). A cor das categorias é do frontend: a API não a guarda.
 */
import type { WealthTreatment } from '../accounts/model/account';
import type { ApiCategory } from '../categories/model/category';

export type { CreateCategoryInput } from '../categories/model/category';

export type { Account, AccountType, CreateAccountInput, UpdateAccountInput } from '../accounts/model/account';
export type { SaveTransactionInput, Transaction, TransactionType } from '../transactions/model/transaction';
export type { SaveTransferInput, Transfer } from '../transfers/model/transfer';

export const accountTypeLabel = {
  CASH: 'Espécie',
  BANK: 'Banco',
  INVESTMENT: 'Investimento',
  CREDIT_CARD: 'Cartão',
  RECEIVABLE: 'Empréstimos',
  POT: 'Caixinha',
} as const;

type AccountNaming = {
  label: string;
  type: keyof typeof accountTypeLabel;
  institutionName: string | null;
  emergencyReserve?: boolean;
  countsAsAvailable?: boolean;
  wealthTreatment?: WealthTreatment;
};

/** Compara nomes sem diferenciar maiúsculas, acentos e espaços repetidos. */
function sameName(a: string, b: string): boolean {
  const normalize = (text: string) => text.trim().replace(/\s+/g, ' ');
  return normalize(a).localeCompare(normalize(b), 'pt-BR', { sensitivity: 'base' }) === 0;
}

/**
 * Instituição da conta, ou `null` quando não há ou quando repete o nome da conta
 * (uma conta "Nubank" no Nubank). Assim a tela não mostra o mesmo nome duas vezes.
 */
export function distinctInstitution(account: AccountNaming): string | null {
  const institution = account.institutionName?.trim();
  return institution && !sameName(institution, account.label) ? institution : null;
}

/** Linha de apoio sob o nome da conta: o tipo, a instituição (se não repetir o nome) e o tratamento, quando não é o comum do tipo. */
export function accountDetail(account: AccountNaming): string {
  const part = account.emergencyReserve ? 'Reserva de emergência' : account.countsAsAvailable ? 'Disponível'
    : account.wealthTreatment === 'OUTSIDE' ? 'Fora do patrimônio'
    : account.wealthTreatment === 'NET_WORTH_ONLY' && (account.type === 'BANK' || account.type === 'CASH') ? 'Só patrimônio' : null;
  return [accountTypeLabel[account.type], distinctInstitution(account), part]
    .filter(Boolean)
    .join(' · ');
}

export type Category = ApiCategory & {
  /** Cor usada em gráficos e marcadores. */
  color: string;
};

const EXPENSE_COLORS = ['#ff8a7e', '#f2c14e', '#7fb8ff', '#c9a7ff', '#7fe0d0', '#f7a8c8', '#ffb86b', '#8a9c94'];
const REVENUE_COLORS = ['#4fd08f', '#9be7bd', '#5fd3e6', '#b8e986'];

/** Dá a cada categoria uma cor fixa, na ordem em que a API as lista, separada por tipo. */
export function withColors(categories: ApiCategory[]): Category[] {
  const counters = { ENTRADA: 0, SAIDA: 0 };
  return categories.map(category => {
    const palette = category.appliesTo === 'ENTRADA' ? REVENUE_COLORS : EXPENSE_COLORS;
    const color = palette[counters[category.appliesTo] % palette.length];
    counters[category.appliesTo] += 1;
    return { ...category, color };
  });
}
