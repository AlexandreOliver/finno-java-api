/** Espécie, banco, investimento, cartão de crédito, o que outras pessoas devem ou caixinha (ADRs 0009, 0025, 0030, 0041 e 0044). */
export type AccountType = 'CASH' | 'BANK' | 'INVESTMENT' | 'CREDIT_CARD' | 'RECEIVABLE' | 'POT';

export function isAccountType(value: unknown): value is AccountType {
  return ['CASH', 'BANK', 'INVESTMENT', 'CREDIT_CARD', 'RECEIVABLE', 'POT'].includes(value as string);
}

/**
 * Como o Finno trata o dinheiro da conta (ADR 0043): disponível para gastar, só no patrimônio, ou fora dos
 * dois, como um cartão de transporte, em que a recarga já é a despesa.
 */
export type WealthTreatment = 'AVAILABLE' | 'NET_WORTH_ONLY' | 'OUTSIDE';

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
  /** Falta enquanto a API publicada é a anterior a ele; use `treatmentOf`. */
  wealthTreatment?: WealthTreatment;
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
  wealthTreatment: WealthTreatment;
}

/** Campos editáveis de uma conta (ADR 0015). */
export interface UpdateAccountInput {
  label: string;
  /** Só muda de banco ou espécie para caixinha (ADR 0044). */
  type: AccountType;
  institutionName: string | null;
  /** Novo saldo na data de abertura; o saldo atual muda pela mesma diferença. */
  openingBalanceCents: number;
  openedOn: string;
  closingDay: number | null;
  dueDay: number | null;
  emergencyReserve: boolean;
  countsAsAvailable: boolean;
  wealthTreatment: WealthTreatment;
}

/** As partes do patrimônio (ADRs 0037 e 0041). Os cartões descontam do disponível. */
export type BalanceParts = {
  availableCents: number;
  reserveCents: number;
  investedCents: number;
  /** Emprestado e ainda não devolvido. */
  receivableCents: number;
  totalCents: number;
};

/** As contas que o usuário movimenta. A de empréstimos só muda ao emprestar, receber de volta ou dar baixa (ADR 0041). */
export function moneyAccounts(accounts: Account[]): Account[] {
  return accounts.filter(account => account.type !== 'RECEIVABLE');
}

type Treated = Pick<Account, 'type' | 'emergencyReserve' | 'countsAsAvailable' | 'wealthTreatment'>;

export function treatmentOf(account: Treated): WealthTreatment {
  return account.wealthTreatment
    ?? (account.emergencyReserve || account.type === 'RECEIVABLE' || (account.type === 'INVESTMENT' && !account.countsAsAvailable)
      ? 'NET_WORTH_ONLY' : 'AVAILABLE');
}

/** Um lugar como o cartão de transporte: nem disponível nem patrimônio (ADR 0043). */
export function isOutsideNetWorth(account: Treated): boolean {
  return treatmentOf(account) === 'OUTSIDE';
}

/** As contas de onde o dinheiro pode sair para outro lugar: as que o usuário movimenta, menos as de fora do patrimônio. */
export function netWorthAccounts(accounts: Account[]): Account[] {
  return moneyAccounts(accounts).filter(account => !isOutsideNetWorth(account));
}

/** Os ids das contas em que os lançamentos não contam como receita nem despesa (ADR 0043). */
export function outsideAccountIds(accounts: Account[]): ReadonlySet<string> {
  return new Set(accounts.filter(isOutsideNetWorth).map(account => account.id));
}

/** Se a conta é uma parte do patrimônio fora do disponível. */
export function isOutsideAvailable(account: Treated & Pick<Account, 'balanceCents'>): boolean {
  // Sem nada emprestado agora, a conta de empréstimos não divide o patrimônio.
  if (account.type === 'RECEIVABLE') {
    return account.balanceCents !== 0;
  }
  return treatmentOf(account) === 'NET_WORTH_ONLY';
}

/** Divide o patrimônio de hoje em disponível, reserva, investido e a receber, com a mesma regra da API. */
export function splitBalance(accounts: Account[]): BalanceParts {
  const parts = { availableCents: 0, reserveCents: 0, investedCents: 0, receivableCents: 0, totalCents: 0 };
  for (const account of accounts.filter(entry => !isOutsideNetWorth(entry))) {
    const part = account.type === 'RECEIVABLE' ? 'receivableCents'
      : !isOutsideAvailable(account) ? 'availableCents' : account.emergencyReserve ? 'reserveCents' : 'investedCents';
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
