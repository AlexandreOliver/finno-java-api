import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Category } from '../finance/model';
import MovementsTable from '../movements/components/MovementsTable';
import type { Movement } from '../movements/model/movement';
import TransactionForm from '../transactions/components/TransactionForm';
import AccountForm from './components/AccountForm';
import BalanceSummary from './components/BalanceSummary';
import CardInvoices from './components/CardInvoices';
import { createTransfer } from '../transfers/api/transfersApi';
import type { Account, CardInvoices as CardInvoicesData } from './model/account';

vi.mock('../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

const bank: Account = {
  id: 'bank', label: 'Conta', type: 'BANK', institutionName: 'Nubank', balanceCents: 300000, upcomingCents: 0,
  openingBalanceCents: 0, openedOn: '2026-01-01', emergencyReserve: false, countsAsAvailable: false, closingDay: null, dueDay: null,
};
const card: Account = {
  id: 'card', label: 'Cartão', type: 'CREDIT_CARD', institutionName: 'Nubank', balanceCents: -20000, upcomingCents: -10000,
  openingBalanceCents: 0, openedOn: '2026-01-01', emergencyReserve: false, countsAsAvailable: false, closingDay: 6, dueDay: 13,
};
const categories: Category[] = [
  { id: 'cat-tech', label: 'Eletrônicos', description: '', appliesTo: 'SAIDA', custom: false, essential: false, color: '#fff' },
  { id: 'cat-income', label: 'Salário', description: '', appliesTo: 'ENTRADA', custom: false, essential: false, color: '#fff' },
];

afterEach(() => {
  vi.clearAllMocks();
});

describe('cartão de crédito', () => {
  test('cria o cartão com os dias e grava o valor devido como saldo negativo', async () => {
    const onCreate = vi.fn().mockResolvedValue('');
    render(<AccountForm onCancel={vi.fn()} onCreate={onCreate} onUpdate={vi.fn()} today="2026-12-20" />);

    fireEvent.click(screen.getByRole('button', { name: 'Cartão' }));
    fireEvent.change(screen.getByLabelText(/^nome$/i), { target: { value: 'Cartão' } });
    fireEvent.change(screen.getByLabelText(/instituição/i), { target: { value: 'Nubank' } });
    fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));
    expect(await screen.findByText(/informe os dias de fechamento e de vencimento/i)).toBeTruthy();
    expect(onCreate).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/dia de fechamento/i), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText(/dia de vencimento/i), { target: { value: '13' } });
    fireEvent.change(screen.getByLabelText(/valor devido na abertura/i), { target: { value: '150,00' } });
    fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));

    await waitFor(() => expect(onCreate).toHaveBeenCalledWith({
      label: 'Cartão',
      type: 'CREDIT_CARD',
      institutionName: 'Nubank',
      openingBalanceCents: -15000,
      openedOn: '2026-12-20',
      closingDay: 6,
      dueDay: 13,
      emergencyReserve: false, countsAsAvailable: false, wealthTreatment: 'AVAILABLE',
    }));
    expect(screen.queryByLabelText(/reserva de emergência/i)).toBeNull();
  });

  test('cria uma conta de investimento marcada como reserva de emergência', async () => {
    const onCreate = vi.fn().mockResolvedValue('');
    render(<AccountForm onCancel={vi.fn()} onCreate={onCreate} onUpdate={vi.fn()} today="2026-12-20" />);

    fireEvent.click(screen.getByRole('button', { name: 'Investimento' }));
    fireEvent.change(screen.getByLabelText(/^nome$/i), { target: { value: 'CDB liquidez diária' } });
    fireEvent.change(screen.getByLabelText(/instituição/i), { target: { value: 'Banco Exemplo' } });
    fireEvent.change(screen.getByLabelText(/saldo inicial/i), { target: { value: '5.000,00' } });
    fireEvent.click(screen.getByLabelText(/é reserva de emergência/i));
    fireEvent.click(screen.getByRole('button', { name: /criar conta/i }));

    await waitFor(() => expect(onCreate).toHaveBeenCalledWith({
      label: 'CDB liquidez diária',
      type: 'INVESTMENT',
      institutionName: 'Banco Exemplo',
      openingBalanceCents: 500000,
      openedOn: '2026-12-20',
      closingDay: null,
      dueDay: null,
      emergencyReserve: true, countsAsAvailable: false, wealthTreatment: 'NET_WORTH_ONLY',
    }));
  });

  test('parcela só despesas no cartão e mostra o valor de cada parcela', async () => {
    const onSubmit = vi.fn().mockResolvedValue('');
    render(
      <TransactionForm
        accounts={[bank, card]}
        categories={categories}
        now="2026-12-20T10:00"
        onCancel={vi.fn()}
        onSubmit={onSubmit}
        timeZone="America/Sao_Paulo"
      />,
    );
    expect(screen.queryByLabelText(/parcelas/i)).toBeNull();

    fireEvent.change(screen.getByLabelText(/^conta$/i), { target: { value: 'card' } });
    fireEvent.change(document.querySelector('input[name="amount"]') as HTMLInputElement, { target: { value: '100,00' } });
    fireEvent.change(screen.getByLabelText(/parcelas/i), { target: { value: '3' } });
    expect(screen.getByText(/1x de R\$\s33,34 \+ 2x de R\$\s33,33/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Receita' }));
    expect(screen.queryByLabelText(/parcelas/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Despesa' }));

    fireEvent.change(screen.getByLabelText(/descrição/i), { target: { value: 'Fone' } });
    fireEvent.click(screen.getByRole('button', { name: /registrar/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      accountId: 'card',
      amountCents: 10000,
      installments: 3,
    })));
  });

  test('mostra a parcela na lista de lançamentos', () => {
    const installment: Movement = {
      id: 'm1', type: 'SAIDA', description: 'Fone', amountCents: 10000, occurredAt: '2026-12-10T12:00', timeZone: 'America/Sao_Paulo',
      accountId: 'card', accountLabel: 'Cartão', accountType: 'CREDIT_CARD', categoryId: 'cat-tech', categoryLabel: 'Eletrônicos',
      sourceAccountId: null, sourceAccountLabel: null, sourceAccountType: null,
      targetAccountId: null, targetAccountLabel: null, targetAccountType: null,
      installment: { number: 2, count: 3, totalAmountCents: 30000, purchasedAt: '2026-11-10T12:00' },
    };
    render(<MovementsTable caption="Lançamentos" categories={categories} emptyMessage="" movements={[installment]} />);

    expect(screen.getByTitle(/Parcela 2 de 3 de uma compra de R\$\s300,00/).textContent).toBe('2/3');
  });

  test('desconta do total o que se deve no cartão', () => {
    render(<BalanceSummary accounts={[bank, card]} />);
    const summary = screen.getByRole('region', { name: 'Resumo dos saldos' });

    expect(within(summary).getByText('No cartão').nextElementSibling?.textContent).toMatch(/−R\$\s200,00/);
    expect(within(summary).getByText('Total').nextElementSibling?.textContent).toMatch(/R\$\s2\.800,00/);
  });

  test('destaca a fatura fechada que falta pagar e abre o pagamento', async () => {
    const data: CardInvoicesData = {
      accountId: 'card',
      closingDay: 6,
      dueDay: 13,
      invoices: [
        {
          month: '2026-12', closingOn: '2026-12-06', dueOn: '2026-12-13', status: 'OVERDUE', totalCents: 10000, paidCents: 4000,
          items: [{
            movementId: 'm1', description: 'Fone', categoryLabel: 'Eletrônicos', occurredAt: '2026-11-10T12:00',
            amountCents: 10000, installmentNumber: 1, installmentCount: 3,
          }],
        },
        { month: '2027-01', closingOn: '2027-01-06', dueOn: '2027-01-13', status: 'OPEN', totalCents: 10000, paidCents: 0, items: [] },
        {
          month: '2027-02', closingOn: '2027-02-06', dueOn: '2027-02-13', status: 'FUTURE', totalCents: 10000, paidCents: 0,
          items: [{
            movementId: 'm1', description: 'Fone', categoryLabel: 'Eletrônicos', occurredAt: '2027-01-10T12:00',
            amountCents: 10000, installmentNumber: 3, installmentCount: 3,
          }],
        },
      ],
    };
    authorizedFetchMock.mockResolvedValue(jsonResponse(data));
    const onPay = vi.fn();
    render(<CardInvoices card={card} onPay={onPay} timeZone="America/Sao_Paulo" version={0} />);

    expect(await screen.findByText(/Fatura de dezembro de 2026 · vence 13\/12/)).toBeTruthy();
    expect(screen.getByText(/R\$\s40,00 já pagos de R\$\s100,00/)).toBeTruthy();
    expect(String(authorizedFetchMock.mock.calls[0][0])).toBe('/api/v1/accounts/card/invoices?timeZone=America%2FSao_Paulo');
    expect(screen.getByText(/Parcelas dos próximos meses/)?.textContent).toMatch(/R\$\s100,00 · terminam na fatura de fev\/2027/);

    const list = screen.getByRole('list', { name: 'Faturas do cartão' });
    fireEvent.click(within(list).getByRole('button', { name: /Dezembro de 2026/ }));
    expect(screen.getByRole('list', { name: 'Compras da fatura de dezembro de 2026' })?.textContent).toMatch(/Fone\s*1\/3/);

    fireEvent.click(screen.getByRole('button', { name: 'Pagar fatura' }));
    expect(onPay).toHaveBeenCalledWith(data.invoices[0]);
  });

  test('aceita a transferência que paga a fatura', async () => {
    authorizedFetchMock.mockResolvedValue(jsonResponse({
      id: 't1', sourceAccountId: 'bank', sourceAccountLabel: 'Conta', sourceAccountType: 'BANK',
      targetAccountId: 'card', targetAccountLabel: 'Cartão', targetAccountType: 'CREDIT_CARD',
      amountCents: 6000, description: 'Fatura de dezembro de 2026', executedAt: '2026-12-20T10:00', timeZone: 'America/Sao_Paulo',
    }, 201));

    const transfer = await createTransfer({
      sourceAccountId: 'bank', targetAccountId: 'card', amountCents: 6000, executedAt: '2026-12-20T10:00',
      timeZone: 'America/Sao_Paulo', description: 'Fatura de dezembro de 2026',
    });

    expect(transfer.targetAccountType).toBe('CREDIT_CARD');
  });
});
