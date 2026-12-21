# ADR 0009: Contas como locais de dinheiro

- Status: Adotada

## Contexto

O objetivo das contas é remontar o patrimônio líquido: mostrar **onde** o dinheiro está (em espécie, no banco A, no banco B) e quanto há em cada lugar. Até aqui, a conta tinha nome, tipo (`CASH` ou `BANK`) e instituição. A instituição era obrigatória para `BANK`, e não havia nada impedindo nomes repetidos.

O contrato que o frontend definiu ([rotas e dados pendentes](../api/rotas-pendentes.md)) pedia um tipo mais detalhado, com `CHECKING` (corrente), `SAVINGS` (poupança) e `CASH`, no lugar de `BANK`.

## Decisão

- **A conta é um local de dinheiro, não um produto bancário.** O tipo continua sendo só `CASH` (espécie) ou `BANK` (banco). Corrente ou poupança não importam para o patrimônio, e a pessoa diferencia contas do mesmo banco pelo nome, por exemplo "Nubank" e "Reserva".
- **O nome é livre**, como "Nubank", "Itaú" ou "Espécie". Ele é normalizado (sem espaços nas pontas e sem espaços repetidos).
- **A instituição é opcional para `BANK`** e proibida para `CASH`. Instituição em branco vira nula. A regra de `CASH` também é garantida por um `CHECK` no banco.
- **Nome único por usuário, junto com a instituição.** A combinação nome e instituição, sem diferenciar maiúsculas, não se repete entre os locais do mesmo usuário. Uma tentativa repetida responde `409`. Instituição nula conta como um valor:
  - "Reserva" do Nubank e "Reserva" do Itaú podem coexistir;
  - duas "Reserva" do Nubank, não;
  - duas "Espécie" sem instituição, também não.

  Um índice único sobre `(owner_id, lower(label), lower(coalesce(institution_name, '')))` garante a regra. O serviço verifica antes de gravar e transforma uma violação causada por requisições simultâneas em `409`.
- **O tipo não entra na chave.** "Nubank" em espécie e "Nubank" no banco, ambos sem instituição, colidem, já que exibiriam o mesmo nome.

## Alternativas descartadas

- **Trocar `BANK` por `CHECKING` e `SAVINGS`.** Acrescenta uma distinção que não muda o patrimônio e obrigaria a pessoa a classificar cada conta.
- **Manter `type` e criar um subtipo.** Seriam duas colunas para um único conceito.
- **Remover a instituição.** Ela permite nomes curtos e repetidos entre bancos ("Reserva" do Nubank e do Itaú), então foi mantida como opcional.
- **Nome único sem considerar a instituição.** Impediria o caso acima.

## Consequências

- O contrato do frontend (`AccountKind` em `features/finance/model.ts`) precisa trocar `CHECKING`/`SAVINGS`/`CASH` por `CASH`/`BANK` quando as telas forem ligadas à API. As telas atuais não foram alteradas nesta etapa.
- A migração `V9` normaliza os nomes existentes, remove a instituição das contas em espécie e acrescenta um sufixo (" (2)") a nomes que ficariam repetidos.
- A conta criada no cadastro do usuário continua sendo "Principal", em espécie.
- Investimentos (valor que oscila sem movimentação) e cartões de crédito (dívida) continuam fora do modelo. Por enquanto, uma dívida aparece como saldo negativo.
- Ainda não há edição nem exclusão de locais.

## Referências

- Entidade: [Account](../Entities/Account.md)
- Migração: `backend/src/main/resources/db/migration/V3__accounts.sql` (consolidada na [ADR 0018](0018-migracoes-consolidadas.md))
- Serviço: `backend/src/main/java/api/financas/services/AccountService.java`
