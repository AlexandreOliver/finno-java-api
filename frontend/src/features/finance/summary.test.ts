import { describe, expect, test } from 'vitest';
import { accountDetail, distinctInstitution, withColors } from './model';
import { monthRange, nextMonthOf, previousMonthOf, savingsRate, signedAmount } from './summary';

describe('summary helpers', () => {
  test('signedAmount usa o tipo para o sinal', () => {
    expect(signedAmount({ type: 'ENTRADA', amountCents: 500 })).toBe(500);
    expect(signedAmount({ type: 'SAIDA', amountCents: 500 })).toBe(-500);
  });

  test('savingsRate é zero sem receita', () => {
    expect(savingsRate(0, -100)).toBe(0);
    expect(savingsRate(1000, 250)).toBe(0.25);
  });

  test('previousMonthOf atravessa a virada do ano', () => {
    expect(previousMonthOf('2026-12')).toBe('2026-11');
    expect(previousMonthOf('2026-01')).toBe('2025-12');
  });

  test('nextMonthOf atravessa a virada do ano', () => {
    expect(nextMonthOf('2026-11')).toBe('2026-12');
    expect(nextMonthOf('2026-12')).toBe('2027-01');
  });

  test('monthRange vai do primeiro ao último dia do mês', () => {
    expect(monthRange('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  test('withColors dá cores estáveis por tipo', () => {
    const colored = withColors([
      { id: 'a', label: 'Moradia', description: '', appliesTo: 'SAIDA', custom: false, essential: false },
      { id: 'b', label: 'Salário', description: '', appliesTo: 'ENTRADA', custom: false, essential: false },
      { id: 'c', label: 'Lazer', description: '', appliesTo: 'SAIDA', custom: true, essential: false },
    ]);
    expect(colored.map(category => category.color)).toEqual(['#ff8a7e', '#4fd08f', '#f2c14e']);
  });
});

describe('nome e instituição das contas', () => {
  test('esconde a instituição quando ela repete o nome da conta', () => {
    expect(accountDetail({ label: 'Nubank', type: 'BANK', institutionName: 'Nubank' })).toBe('Banco');
    expect(accountDetail({ label: ' nubank ', type: 'BANK', institutionName: 'NuBank' })).toBe('Banco');
    expect(accountDetail({ label: 'Itaú', type: 'BANK', institutionName: 'Itau' })).toBe('Banco');
    expect(distinctInstitution({ label: 'Nubank', type: 'BANK', institutionName: 'Nubank' })).toBeNull();
  });

  test('mostra a instituição quando o nome é outro', () => {
    expect(accountDetail({ label: 'Reserva', type: 'BANK', institutionName: 'Nubank' })).toBe('Banco · Nubank');
    expect(distinctInstitution({ label: 'Saldo', type: 'BANK', institutionName: 'Picpay' })).toBe('Picpay');
  });

  test('sem instituição, só o tipo', () => {
    expect(accountDetail({ label: 'Carteira', type: 'CASH', institutionName: null })).toBe('Espécie');
    expect(accountDetail({ label: 'Conta', type: 'BANK', institutionName: '  ' })).toBe('Banco');
  });
});
