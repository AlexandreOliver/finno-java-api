import type { Account, BalancePoint, Category, MonthTotals, Transaction } from './model';

/*
 * Dados de exemplo da interface. Eles não vêm da API: definem o que cada tela
 * precisa para funcionar até a integração cobrir esse contrato.
 */

export const SAMPLE_MONTH = '2026-12';

export const sampleCategories: Category[] = [
  { id: 'moradia', label: 'Moradia', appliesTo: 'SAIDA', color: '#ff8a7e' },
  { id: 'alimentacao', label: 'Alimentação', appliesTo: 'SAIDA', color: '#f2c14e' },
  { id: 'transporte', label: 'Transporte', appliesTo: 'SAIDA', color: '#7fb8ff' },
  { id: 'lazer', label: 'Lazer', appliesTo: 'SAIDA', color: '#c9a7ff' },
  { id: 'saude', label: 'Saúde', appliesTo: 'SAIDA', color: '#7fe0d0' },
  { id: 'outros', label: 'Outros', appliesTo: 'SAIDA', color: '#8a9c94' },
  { id: 'renda', label: 'Renda', appliesTo: 'ENTRADA', color: '#4fd08f' },
  { id: 'renda-extra', label: 'Renda extra', appliesTo: 'ENTRADA', color: '#9be7bd' },
];

export const sampleAccounts: Account[] = [
  { id: 'principal', label: 'Conta principal', kind: 'CHECKING', institutionName: 'Banco Exemplo', openingBalanceCents: 609925 },
  { id: 'reserva', label: 'Reserva', kind: 'SAVINGS', institutionName: 'Banco Exemplo', openingBalanceCents: 300000 },
  { id: 'carteira', label: 'Carteira', kind: 'CASH', institutionName: null, openingBalanceCents: 25000 },
];

export const sampleTransactions: Transaction[] = [
  { id: 't1', description: 'Salário', type: 'ENTRADA', categoryId: 'renda', accountId: 'principal', amountCents: 620000, paidAt: '2026-12-05' },
  { id: 't2', description: 'Feira', type: 'SAIDA', categoryId: 'alimentacao', accountId: 'carteira', amountCents: 4500, paidAt: '2026-12-07' },
  { id: 't3', description: 'Mercado Pão Dourado', type: 'SAIDA', categoryId: 'alimentacao', accountId: 'principal', amountCents: 28630, paidAt: '2026-12-08' },
  { id: 't4', description: 'Aluguel', type: 'SAIDA', categoryId: 'moradia', accountId: 'principal', amountCents: 164000, paidAt: '2026-12-10' },
  { id: 't5', description: 'Internet', type: 'SAIDA', categoryId: 'moradia', accountId: 'principal', amountCents: 11990, paidAt: '2026-12-12' },
  { id: 't6', description: 'Presente de aniversário', type: 'SAIDA', categoryId: 'outros', accountId: 'principal', amountCents: 14000, paidAt: '2026-12-13' },
  { id: 't7', description: 'Restaurante', type: 'SAIDA', categoryId: 'lazer', accountId: 'principal', amountCents: 18700, paidAt: '2026-12-14' },
  { id: 't8', description: 'Conta de luz', type: 'SAIDA', categoryId: 'moradia', accountId: 'principal', amountCents: 21000, paidAt: '2026-12-15' },
  { id: 't9', description: 'Academia', type: 'SAIDA', categoryId: 'saude', accountId: 'principal', amountCents: 11990, paidAt: '2026-12-15' },
  { id: 't10', description: 'Delivery de comida', type: 'SAIDA', categoryId: 'alimentacao', accountId: 'principal', amountCents: 6490, paidAt: '2026-12-16' },
  { id: 't11', description: 'Posto de combustível', type: 'SAIDA', categoryId: 'transporte', accountId: 'principal', amountCents: 22000, paidAt: '2026-12-17' },
  { id: 't12', description: 'Freela: site institucional', type: 'ENTRADA', categoryId: 'renda-extra', accountId: 'principal', amountCents: 115000, paidAt: '2026-12-18' },
  { id: 't13', description: 'Farmácia', type: 'SAIDA', categoryId: 'saude', accountId: 'principal', amountCents: 7485, paidAt: '2026-12-19' },
  { id: 't14', description: 'Cinema', type: 'SAIDA', categoryId: 'lazer', accountId: 'carteira', amountCents: 9600, paidAt: '2026-12-20' },
  { id: 't15', description: 'Mercado Pão Dourado', type: 'SAIDA', categoryId: 'alimentacao', accountId: 'principal', amountCents: 31240, paidAt: '2026-12-21' },
  { id: 't16', description: 'Uber', type: 'SAIDA', categoryId: 'transporte', accountId: 'principal', amountCents: 3890, paidAt: '2026-12-21' },
];

/** Saldo total no fim de cada mês anterior ao mês de exemplo. */
export const sampleBalanceHistory: BalancePoint[] = [
  { month: '2026-01', balanceCents: 60000 },
  { month: '2026-02', balanceCents: 95000 },
  { month: '2026-03', balanceCents: 130000 },
  { month: '2026-04', balanceCents: 170000 },
  { month: '2026-05', balanceCents: 205000 },
  { month: '2026-06', balanceCents: 241925 },
  { month: '2026-07', balanceCents: 373925 },
  { month: '2026-08', balanceCents: 459925 },
  { month: '2026-09', balanceCents: 688925 },
  { month: '2026-10', balanceCents: 716925 },
  { month: '2026-11', balanceCents: 934925 },
];

/** Totais do mês anterior, para as comparações do painel. */
export const samplePreviousMonth: MonthTotals = { revenueCents: 665000, expenseCents: 447000 };
