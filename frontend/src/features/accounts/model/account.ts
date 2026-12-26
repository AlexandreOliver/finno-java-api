/** Espécie, banco, investimento ou cartão de crédito (ADRs 0009, 0025 e 0030). */
export type AccountType = 'CASH' | 'BANK' | 'INVESTMENT' | 'CREDIT_CARD';

export function isAccountType(value: unknown): value is AccountType {
  return value === 'CASH' || value === 'BANK' || value === 'INVESTMENT' || value === 'CREDIT_CARD';
}

export interface Account {
  id: string;
  label: string;
  type: AccountType;
  institutionName: string | null;
  /**
   * Saldo atual em centavos (ADR 0010); pode ser negativo. No cartão, é o que se deve até o mês
   * corrente, sem as parcelas dos meses seguintes (ADR 0025).
   */
  balanceCents: number;
  /** Parcelas de meses futuros, ainda fora do saldo; negativa num cartão com compras parceladas. */
  upcomingCents: number;
  /** Saldo na data de abertura, em centavos (ADR 0014). */
  openingBalanceCents: number;
  /** Data local de abertura, como "2026-01-15" (ADR 0014). */
  openedOn: string;
  /** Dia de fechamento da fatura, de 1 a 31; só no cartão. */
  closingDay: number | null;
  /** Dia de vencimento da fatura, de 1 a 31; só no cartão. */
  dueDay: number | null;
  /** Faz parte da reserva de emergência (ADR 0030); nunca num cartão. */
  emergencyReserve: boolean;
  /** Um investimento que conta como saldo disponível (ADR 0037); falso nos outros tipos e na reserva. */
  countsAsAvailable: boolean;
}

export interface CreateAccountInput {
  label: string;
  type: AccountType;
  institutionName: string | null;
  /** Saldo na data de abertura, em centavos (ADR 0010); pode ser negativo. */
  openingBalanceCents: number;
  /** Data local de abertura, como "2026-01-15"; não pode ser futura (ADR 0014). */
  openedOn: string;
  /** Obrigatórios no cartão e `null` nos outros tipos (ADR 0025). */
  closingDay: number | null;
  dueDay: number | null;
  /** Faz parte da reserva de emergência (ADR 0030); falso no cartão. */
  emergencyReserve: boolean;
  countsAsAvailable: boolean;
}

/** Campos editáveis de uma conta (ADR 0015). O tipo não muda. */
export interface UpdateAccountInput {
  label: string;
  institutionName: string | null;
  /** Novo saldo na data de abertura; o saldo atual muda pela mesma diferença. */
  openingBalanceCents: number;
  openedOn: string;
  closingDay: number | null;
  dueDay: number | null;
  emergencyReserve: boolean;
  countsAsAvailable: boolean;
}

/** As três partes do patrimônio (ADR 0037). Os cartões descontam do disponível. */
export type BalanceParts = { availableCents: number; reserveCents: number; investedCents: number; totalCents: number };

export function isOutsideAvailable(account: Pick<Account, 'type' | 'emergencyReserve' | 'countsAsAvailable'>): boolean {
  return account.emergencyReserve || (account.type === 'INVESTMENT' && !account.countsAsAvailable);
}

/** Divide o saldo de hoje em disponível, reserva e investido, com a mesma regra da API. */
export function splitBalance(accounts: Account[]): BalanceParts {
  const parts = { availableCents: 0, reserveCents: 0, investedCents: 0, totalCents: 0 };
  for (const account of accounts) {
    const part = !isOutsideAvailable(account) ? 'availableCents' : account.emergencyReserve ? 'reserveCents' : 'investedCents';
    parts[part] += account.balanceCents;
    parts.totalCents += account.balanceCents;
  }
  return parts;
}

/** Situação de uma fatura no dia de hoje (ADR 0025). */
export type InvoiceStatus = 'OPEN' | 'FUTURE' | 'CLOSED' | 'OVERDUE' | 'PAID';

/** Uma linha do cartão dentro de uma fatura: parcela, compra à vista, estorno ou saldo inicial. */
export interface InvoiceItem {
  /** `null` no saldo inicial. */
  movementId: string | null;
  description: string;
  categoryLabel: string | null;
  occurredAt: string;
  /** Quanto soma à fatura; negativo num estorno. */
  amountCents: number;
  installmentNumber: number;
  installmentCount: number;
}

export interface CardInvoice {
  /** Mês em que a fatura fecha, como "2027-01". */
  month: string;
  closingOn: string;
  dueOn: string;
  status: InvoiceStatus;
  totalCents: number;
  /** Parte do total já coberta pelos pagamentos; eles quitam as faturas mais antigas primeiro. */
  paidCents: number;
  items: InvoiceItem[];
}

/** Resposta de `GET /api/v1/accounts/{id}/invoices`, da fatura mais antiga para a mais nova. */
export interface CardInvoices {
  accountId: string;
  closingDay: number;
  dueDay: number;
  invoices: CardInvoice[];
}
