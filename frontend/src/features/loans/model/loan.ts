/** Devolução (o dinheiro voltou) ou baixa (não vai voltar e virou despesa) de um empréstimo (ADR 0041). */
export interface LoanSettlement {
  id: string;
  type: 'REPAYMENT' | 'WRITE_OFF';
  amountCents: number;
  occurredAt: string;
  /** A conta que recebeu a devolução ou a categoria da baixa. */
  label: string;
}

/** Item de `GET /api/v1/loans`. */
export interface Loan {
  /** O da transferência para a conta de empréstimos; é ela que se exclui. */
  id: string;
  person: string;
  description: string | null;
  amountCents: number;
  /** O que falta voltar; zero quando quitado. */
  outstandingCents: number;
  lentAt: string;
  timeZone: string;
  accountId: string;
  accountLabel: string;
  settlements: LoanSettlement[];
}

export interface SaveLoanInput {
  accountId: string;
  amountCents: number;
  lentAt: string;
  timeZone: string;
  person: string;
  description: string | null;
}

export interface RepaymentInput {
  accountId: string;
  amountCents: number;
  receivedAt: string;
  timeZone: string;
}

export interface WriteOffInput {
  categoryId: string;
  amountCents: number;
  writtenOffAt: string;
  timeZone: string;
}

export type Debtor = { person: string; outstandingCents: number; loans: Loan[] };

/** "joão" e "João" são a mesma pessoa. */
const personKey = (person: string) => person.trim().toLocaleLowerCase('pt-BR');

/** Os empréstimos em aberto por pessoa, de quem deve mais para quem deve menos. */
export function debtorsOf(loans: Loan[]): Debtor[] {
  const debtors = new Map<string, Debtor>();
  for (const loan of loans.filter(item => item.outstandingCents > 0)) {
    const key = personKey(loan.person);
    const debtor = debtors.get(key) ?? { person: loan.person, outstandingCents: 0, loans: [] };
    debtor.outstandingCents += loan.outstandingCents;
    debtor.loans.push(loan);
    debtors.set(key, debtor);
  }
  return [...debtors.values()].sort((a, b) => b.outstandingCents - a.outstandingCents);
}

/** Os nomes já usados, sem repetir, em ordem alfabética. */
export function peopleOf(loans: Loan[]): string[] {
  return [...new Map(loans.map(loan => [personKey(loan.person), loan.person])).values()]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
