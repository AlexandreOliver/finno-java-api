import { throwResponseError } from '../../../shared/api/ApiError';
import { authorizedFetch } from '../../auth/api/authApi';

export interface SaveRefundInput {
  /** Onde o dinheiro entrou: o cartão, num estorno na fatura, ou outra conta. */
  accountId: string;
  amountCents: number;
  /** Data e hora local, como "2026-12-20T14:35" (ADR 0011). */
  receivedAt: string;
  timeZone: string;
}

async function send(path: string, method: 'POST' | 'PUT' | 'DELETE', fallback: string, body?: unknown): Promise<void> {
  const response = await authorizedFetch(path, {
    method,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    await throwResponseError(response, fallback);
  }
}

const purchasePath = (purchaseId: string) => `/api/v1/transactions/${encodeURIComponent(purchaseId)}`;

/** Registra um reembolso, total ou parcial, de uma compra no cartão (ADR 0042). */
export function createRefund(purchaseId: string, input: SaveRefundInput): Promise<void> {
  return send(`${purchasePath(purchaseId)}/refunds`, 'POST', 'Não foi possível registrar o reembolso.', input);
}

export function deleteRefund(id: string): Promise<void> {
  return send(`/api/v1/refunds/${encodeURIComponent(id)}`, 'DELETE', 'Não foi possível excluir o reembolso.');
}

/** Marca a compra como aguardando `amountCents` a mais do que já foi reembolsado. */
export function expectRefund(purchaseId: string, amountCents: number): Promise<void> {
  return send(`${purchasePath(purchaseId)}/expected-refund`, 'PUT', 'Não foi possível marcar a compra.', { amountCents });
}

export function stopExpectingRefund(purchaseId: string): Promise<void> {
  return send(`${purchasePath(purchaseId)}/expected-refund`, 'DELETE', 'Não foi possível desmarcar a compra.');
}
