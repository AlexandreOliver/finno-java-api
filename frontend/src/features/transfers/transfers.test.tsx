import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import BalanceSummary from '../accounts/components/BalanceSummary';
import type { Account } from '../accounts/model/account';
import { createTransfer, fetchTransfers } from './api/transfersApi';
import TransferForm from './components/TransferForm';
import TransferList from './components/TransferList';
import type { Transfer } from './model/transfer';

vi.mock('../auth/api/authApi', () => ({ authorizedFetch: vi.fn() }));
const { authorizedFetch } = await import('../auth/api/authApi');
const authorizedFetchMock = vi.mocked(authorizedFetch);

const accounts: Account[] = [
  { id: 'cash', label: 'Carteira', type: 'CASH', institutionName: null, balanceCents: 5010, openingBalanceCents: 0, openedOn: '2026-01-01' },
  { id: 'bank', label: 'Conta corrente', type: 'BANK', institutionName: 'Banco Exemplo', balanceCents: 120020, openingBalanceCents: 0, openedOn: '2026-01-01' },
];

const transfer: Transfer = {
  id: 't1',
  sourceAccountId: 'bank',
  sourceAccountLabel: 'Conta corrente',
  sourceAccountType: 'BANK',
  targetAccountId: 'cash',
  targetAccountLabel: 'Carteira',
  targetAccountType: 'CASH',
  amountCents: 15000,
  description: 'Saque',
  executedAt: '2026-12-20T14:35',
  timeZone: 'America/Sao_Paulo',
};

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status < 400, status, json: async () => body } as Response;
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('BalanceSummary', () => {
  test('soma o total e separa espécie e bancos', () => {
    render(<BalanceSummary accounts={accounts} />);
    const summary = screen.getByLabelText('Resumo dos saldos');
    expect(summary.textContent).toMatch(/Total\s*R\$\s1\.250,30/);
    expect(summary.textContent).toMatch(/Em espécie\s*R\$\s50,10/);
    expect(summary.textContent).toMatch(/Em bancos\s*R\$\s1\.200,20/);
  });
});

describe('TransferForm', () => {
  function renderForm(onSubmit = vi.fn(async () => true)) {
    render(
      <TransferForm accounts={accounts} feedback="" feedbackType="success" isSubmitting={false} onSubmit={onSubmit} now="2026-12-20T15:00" timeZone="America/Sao_Paulo" />,
    );
    return onSubmit;
  }

  function submit() {
    fireEvent.submit(screen.getByRole('button', { name: 'Transferir' }).closest('form')!);
  }

  test('envia o valor em centavos e limpa os campos após salvar', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByLabelText('Valor transferido'), { target: { value: '1.234,56' } });
    fireEvent.change(screen.getByLabelText(/observação/i), { target: { value: '  Depósito  ' } });
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      sourceAccountId: 'cash',
      targetAccountId: 'bank',
      amountCents: 123456,
      executedAt: '2026-12-20T15:00',
      timeZone: 'America/Sao_Paulo',
      description: 'Depósito',
    }));
    await waitFor(() => expect((screen.getByLabelText('Valor transferido') as HTMLInputElement).value).toBe(''));
  });

  test('recusa origem e destino iguais', () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByLabelText('Destino'), { target: { value: 'cash' } });
    fireEvent.change(screen.getByLabelText('Valor transferido'), { target: { value: '10' } });
    submit();
    expect(screen.getByRole('alert').textContent).toMatch(/origem e destino diferentes/i);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('recusa valor inválido e data futura', () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByLabelText('Valor transferido'), { target: { value: '0' } });
    submit();
    expect(screen.getByRole('alert').textContent).toMatch(/valor positivo/i);

    fireEvent.change(screen.getByLabelText('Valor transferido'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText(/data e hora da transferência/i), { target: { value: '2026-12-20T15:01' } });
    submit();
    expect(screen.getByRole('alert').textContent).toMatch(/futuro/i);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('TransferList', () => {
  test('lista as transferências e pede a exclusão', () => {
    const onDelete = vi.fn();
    render(<TransferList deletingId={null} isLoading={false} onDelete={onDelete} transfers={[transfer]} />);
    expect(screen.getByRole('list', { name: 'Transferências' }).textContent).toMatch(/20 dez 2026, 14:35 · Saque/);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir transferência Conta corrente para Carteira' }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão da transferência Conta corrente para Carteira' }));
    expect(onDelete).toHaveBeenCalledWith(transfer);
  });

  test('mostra o estado vazio', () => {
    render(<TransferList deletingId={null} isLoading={false} onDelete={vi.fn()} transfers={[]} />);
    expect(screen.queryByText('Nenhuma transferência registrada.')).not.toBeNull();
  });
});

describe('transfersApi', () => {
  test('aceita a resposta no formato do TransferResponse da API', async () => {
    authorizedFetchMock.mockResolvedValueOnce(jsonResponse([transfer]));
    await expect(fetchTransfers()).resolves.toEqual([transfer]);
    expect(authorizedFetchMock).toHaveBeenCalledWith('/api/v1/transfers');
  });

  test('rejeita uma resposta fora do contrato', async () => {
    authorizedFetchMock.mockResolvedValueOnce(jsonResponse([{ ...transfer, amountCents: 150.5 }]));
    await expect(fetchTransfers()).rejects.toThrow(/lista de transferências inválida/);
  });

  test('envia o cadastro como JSON', async () => {
    authorizedFetchMock.mockResolvedValueOnce(jsonResponse(transfer, 201));
    const input = { sourceAccountId: 'bank', targetAccountId: 'cash', amountCents: 15000, executedAt: '2026-12-20T14:35', timeZone: 'America/Sao_Paulo', description: null };
    await createTransfer(input);
    expect(authorizedFetchMock).toHaveBeenCalledWith('/api/v1/transfers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  });
});
