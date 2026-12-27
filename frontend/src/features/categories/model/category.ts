import type { TransactionType } from '../../transactions/model/transaction';

/** Resposta de `GET /api/v1/categories` (ADR 0008). */
export interface ApiCategory {
  id: string;
  label: string;
  description: string;
  /** Tipo de movimentação em que a categoria pode ser usada. */
  appliesTo: TransactionType;
  /** `true` para categorias criadas pelo usuário; `false` para as do sistema. */
  custom: boolean;
  /** Se o usuário a marcou como essencial (ADR 0040); sempre `false` nas de receita. */
  essential: boolean;
}

/** Corpo de `POST /api/v1/categories`. */
export interface CreateCategoryInput {
  label: string;
  description: string;
  appliesTo: TransactionType;
}
