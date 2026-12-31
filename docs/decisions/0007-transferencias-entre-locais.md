# ADR 0007: Transferências entre locais de dinheiro

- Status: Adotada. A persistência foi revista na [ADR 0020](0020-livro-razao.md): a transferência passou a ser um cabeçalho do livro-razão com duas linhas, e as regras abaixo continuam valendo. A [ADR 0043](0043-tratamento-das-contas.md) abriu uma exceção: transferir para uma conta fora do patrimônio é despesa.

## Contexto

Uma pessoa guarda dinheiro em lugares diferentes: em espécie, numa ou mais carteiras (`CASH`), e em contas bancárias (`BANK`). Com frequência ela move dinheiro entre esses lugares: saca no caixa eletrônico, deposita em espécie no banco, envia de um banco para outro ou junta o dinheiro de duas carteiras.

Essas operações mudam **onde** o dinheiro está, mas não **quanto** a pessoa tem. A soma dos saldos de todos os locais deve ser a mesma antes e depois.

Já receber dinheiro em espécie de outra pessoa aumenta o total. Isso continua sendo uma receita (`ENTRADA`) lançada numa carteira `CASH` (ver [ADR 0003](0003-expenses-and-revenues.md)). Levar esse dinheiro ao banco depois é uma transferência.

Até aqui, o único jeito de registrar um saque seria lançar uma despesa numa conta e uma receita na outra. Isso inflaria receitas e despesas no dashboard e exigiria escolher categorias sem sentido.

## Decisão

- A transferência é uma entidade própria (`transfers`), separada de `transactions`. Não tem tipo `ENTRADA`/`SAIDA` nem categoria, e não entra nos totais de receitas e despesas.
- Ela registra a conta de origem, a conta de destino, o valor positivo em centavos, a data e hora local de execução, com o fuso de quem registrou (não futura; ver [ADR 0011](0011-data-hora-local-com-fuso.md)) e uma observação opcional.
- Origem e destino devem ser diferentes, e os dois devem pertencer ao usuário autenticado. Conta de outro usuário é tratada como inexistente (`404`). A regra de contas diferentes também é garantida por um `CHECK` no banco.
- Vale entre quaisquer tipos de local: `CASH`→`BANK`, `BANK`→`CASH`, `BANK`→`BANK` e `CASH`→`CASH`.
- Criar uma transferência debita a origem e credita o destino pelo mesmo valor, na mesma transação de banco de dados. Assim, a soma dos saldos do usuário fica inalterada.
- As duas contas são travadas (`PESSIMISTIC_WRITE`) sempre na ordem do id, para que transferências simultâneas em sentidos opostos não entrem em deadlock.
- O saldo da origem pode ficar negativo, como já acontece com movimentações (por exemplo, conta bancária usando limite).
- A exclusão é permanente e reverte os dois saldos, seguindo a mesma política da [ADR 0006](0006-exclusao-de-movimentacoes.md). Não há edição nesta etapa: para corrigir, exclua e registre de novo.
- A tabela não tem `owner_id`. A posse é derivada da conta de origem, como `transactions` faz com `account`, e origem e destino são sempre do mesmo usuário.

## Alternativas descartadas

- **Lançar uma `SAIDA` na origem e uma `ENTRADA` no destino.** Distorceria os totais de receitas e despesas, exigiria categorias artificiais e deixaria as duas metades sujeitas a ser editadas ou excluídas separadamente, quebrando o total.
- **Alterar o tipo da conta (`CASH` ↔ `BANK`).** Não representa o caso real: a pessoa costuma ter os dois ao mesmo tempo, e move só parte do dinheiro.
- **Ajustar os saldos manualmente, sem registro.** Perderia o histórico de onde o dinheiro foi parar.

## Consequências

- O dashboard e as listas de movimentações continuam mostrando só o que muda o total (receitas e despesas). As transferências devem aparecer numa lista própria, na tela de contas.
- A tela de contas deve mostrar o total geral e os subtotais "Em espécie" e "Em bancos", deixando visível que a transferência só redistribui o dinheiro.
- No frontend, o cliente da API e os componentes (`TransferForm`, `TransferList`, `BalanceSummary`) já existem, mas ainda não estão nas telas: elas usam os dados de exemplo de `features/finance` até a API cobrir o contrato descrito em [rotas e dados pendentes](../api/rotas-pendentes.md).
- Uma transferência excluída não pode ser recuperada. Se uma futura política de retenção ou auditoria substituir a ADR 0006, esta decisão deve ser revista junto com ela.
- Tarifas bancárias de transferência (por exemplo, TED paga) não fazem parte da transferência: devem ser lançadas como despesa separada.
- Conversão entre moedas não é suportada; todo valor está em reais, guardado e trafegado em centavos ([ADR 0002](0002-money-value-objects.md) e [ADR 0010](0010-valores-em-centavos-na-api.md)).

## Referências

- Entidade: [Transfer](../Entities/Transfer.md)
- Migração: `backend/src/main/resources/db/migration/V6__transfers.sql` (consolidada na [ADR 0018](0018-migracoes-consolidadas.md))
- Serviço: `backend/src/main/java/api/financas/services/TransferService.java`
- Frontend: `frontend/src/features/transfers/`
