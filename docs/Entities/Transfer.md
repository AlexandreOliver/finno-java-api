# Entidade `Transfer`

Representa dinheiro movido entre dois locais (`Account`) do mesmo usuário: um saque, um depósito em espécie ou um envio entre bancos. A transferência não é receita nem despesa, porque muda onde o dinheiro está mas não o total. A decisão e as alternativas estão na [ADR 0007](../decisions/0007-transferencias-entre-locais.md).

A exceção é a **recarga**, para uma conta fora do patrimônio, como um cartão de transporte: tem categoria e conta como despesa ([ADR 0043](../decisions/0043-tratamento-das-contas.md)).

## Atributos

| Atributo        | Tipo no domínio | Persistência        | Observações                                                   |
|-----------------|-----------------|---------------------|---------------------------------------------------------------|
| `id`            | `UUID`          | `uuid`              | Gerado na persistência.                                       |
| `sourceAccount` | `Account`       | `source_account_id` | Local de onde o dinheiro sai.                                 |
| `targetAccount` | `Account`       | `target_account_id` | Local para onde o dinheiro vai; diferente da origem.          |
| `amount`        | `Money`         | `integer`           | Valor positivo em centavos; na API, `amountCents` (inteiro).  |
| `description`   | `String?`       | `varchar(200)`      | Observação opcional; texto em branco vira `null`.             |
| `category`      | `Category?`     | `category_id`       | Categoria de despesa; obrigatória numa recarga e proibida nas demais. |
| `executedAt`    | `LocalDateTime` | `timestamp`         | Data e hora local da transferência, com minutos; não pode ser futura ([ADR 0011](../decisions/0011-data-hora-local-com-fuso.md)). |
| `timeZone`      | `String`        | `time_zone`         | Fuso IANA de quem registrou, como `America/Sao_Paulo`.        |
| `createdAt`     | `Instant`       | `timestamp`         | Momento do registro; desempata a ordenação.                   |

## Regras

- Origem e destino são diferentes (validado na API e por `CHECK` no banco) e pertencem ao usuário autenticado.
- Criar uma transferência debita `amount` da origem e credita o mesmo valor no destino, na mesma transação de banco. A soma dos saldos do usuário não muda.
- O saldo da origem pode ficar negativo.
- A transferência não tem categoria nem aparece em receitas ou despesas, exceto a recarga, que soma nas despesas da categoria dela.
- Uma conta fora do patrimônio não pode ser a origem (`400`): o dinheiro não volta.
- A exclusão é permanente e reverte os dois saldos. Não há edição.
- Receber dinheiro de outra pessoa **não** é transferência: é uma receita (`ENTRADA`) no local que recebeu.
- Desde a V7, a transferência é gravada no [livro-razão](./Ledger.md): um cabeçalho `TRANSFERENCIA` com duas linhas, negativa na origem e positiva no destino, que somam zero ([ADR 0020](../decisions/0020-livro-razao.md)). O contrato da API não mudou.
- O id de uma receita ou despesa responde `404` em `DELETE /api/v1/transfers/{id}`.

## API

Todas as rotas exigem `Authorization: Bearer <accessToken>`.

- `GET /api/v1/transfers?from=YYYY-MM-DD&to=YYYY-MM-DD` lista as transferências do usuário, da mais recente para a mais antiga. Os limites são opcionais e inclusivos, comparados com a data local de cada transferência; `from` posterior a `to` retorna `400`.
- As transferências também aparecem, paginadas e misturadas a receitas e despesas, em `GET /api/v1/movements` ([livro-razão](./Ledger.md#lista-unificada)).
- `POST /api/v1/transfers` cria uma transferência e retorna `201 Created`. Corpo:

  ```json
  {
    "sourceAccountId": "uuid",
    "targetAccountId": "uuid",
    "amountCents": 12050,
    "executedAt": "2026-12-20T14:35",
    "timeZone": "America/Sao_Paulo",
    "description": "Depósito em espécie"
  }
  ```

  `amountCents` é um inteiro de `1` a `2147483647` (centavos); decimais respondem `400` ([ADR 0010](../decisions/0010-valores-em-centavos-na-api.md)). `description` é opcional, com até 200 caracteres. `categoryId` vai só na recarga; a resposta traz `categoryId` e `categoryLabel`, nulos nas demais.
- `DELETE /api/v1/transfers/{id}` exclui a transferência, reverte os saldos e retorna `204 No Content`.
- Respostas de erro: `400` para origem igual ao destino, data futura, valor inválido ou saldo fora do limite; `404` para conta ou transferência inexistente ou de outro usuário.

Formato da resposta:

```json
{
  "id": "uuid",
  "sourceAccountId": "uuid",
  "sourceAccountLabel": "Carteira",
  "sourceAccountType": "CASH",
  "targetAccountId": "uuid",
  "targetAccountLabel": "Conta corrente",
  "targetAccountType": "BANK",
  "amountCents": 12050,
  "description": "Depósito em espécie",
  "executedAt": "2026-12-20T14:35",
  "timeZone": "America/Sao_Paulo"
}
```

## Persistência e código

- Tabelas `movements` e `ledger_entries`: `backend/src/main/resources/db/migration/V7__ledger.sql` (a antiga `transfers`, da V6, ficou como `legacy_transfers`).
- Entidades JPA: `backend/src/main/java/api/financas/entity/MovementEntity.java` e `LedgerEntryEntity.java`.
- Serviço: `backend/src/main/java/api/financas/services/TransferService.java`.
- Controller: `backend/src/main/java/api/financas/controllers/TransferController.java`.
- Testes: `backend/src/test/java/api/financas/TransferServiceTest.java`.
- Frontend: `frontend/src/features/transfers/` (cliente, formulário e lista) e `frontend/src/features/accounts/components/BalanceSummary.tsx`. Aparecem na tela de contas, que lista, registra e exclui transferências e mostra o total em espécie e em bancos ([ADR 0016](../decisions/0016-frontend-ligado-a-api.md)).
