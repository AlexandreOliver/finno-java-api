import type { AccountType } from '../../accounts/model/account';

/**
 * Transferência entre dois locais de dinheiro do mesmo usuário (ADR 0007).
 * Não é receita nem despesa: só muda onde o dinheiro está. A exceção é a recarga, para uma conta fora do
 * patrimônio, que tem categoria e conta como despesa (ADR 0043).
 */
export interface Transfer {
  id: string;
  sourceAccountId: string;
  sourceAccountLabel: string;
  sourceAccountType: AccountType;
  targetAccountId: string;
  targetAccountLabel: string;
  targetAccountType: AccountType;
  /** Valor positivo em centavos (ADR 0010). */
  amountCents: number;
  description: string | null;
  /** Data e hora local, como "2026-12-20T14:35" (ADR 0011). */
  executedAt: string;
  /** Fuso IANA de quem registrou, como "America/Sao_Paulo". */
  timeZone: string;
}

export interface SaveTransferInput {
  sourceAccountId: string;
  targetAccountId: string;
  /** Valor positivo em centavos (ADR 0010). */
  amountCents: number;
  /** Data e hora local, como "2026-12-20T14:35" (ADR 0011). */
  executedAt: string;
  /** Fuso IANA de quem registrou, como "America/Sao_Paulo". */
  timeZone: string;
  description: string | null;
  /** Categoria da despesa, só quando o destino está fora do patrimônio. */
  categoryId?: string;
}
