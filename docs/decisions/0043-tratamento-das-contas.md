# ADR 0043: Disponível, só patrimônio ou fora do patrimônio

- Status: Adotada; a [ADR 0044](0044-caixinha.md) acrescenta a caixinha, que nunca é disponível.
- Substitui a marca `countsAsAvailable` da [ADR 0037](0037-saldo-disponivel-reserva-e-investido.md) e abre uma exceção na regra das transferências da [ADR 0007](0007-transferencias-entre-locais.md).

## Contexto

O usuário quer acompanhar o saldo do cartão de transporte. O dinheiro recarregado não volta e só paga passagem: não é disponível nem patrimônio, e a despesa acontece na recarga. As contas da reserva também ficam fora do disponível, mas são patrimônio, e transferir para elas não é despesa.

Um tipo de conta só para o transporte resolveria este caso e mais nenhum. O usuário pediu que a conta diga onde o dinheiro está e que uma configuração, escolhida na criação, diga como o Finno a trata.

## Decisão

### Uma escolha por conta

`wealth_treatment` (na API, `wealthTreatment`):

| Opção | Disponível | Patrimônio | Transferir para ela |
|-------|------------|------------|---------------------|
| `AVAILABLE` (Disponível) | sim | sim | não é despesa |
| `NET_WORTH_ONLY` (Só patrimônio) | não | sim | não é despesa |
| `OUTSIDE` (Fora do patrimônio) | não | não | é despesa, com categoria |

- Sem uma escolha, investimentos e reserva são só patrimônio, e as outras contas, disponíveis.
- O cartão de crédito é sempre disponível, porque a dívida desconta. A reserva e "A receber" são sempre só patrimônio (`400` e `CHECK`). A marca de reserva continua, porque metas e previsão a distinguem dos investimentos.
- Uma conta só patrimônio que não é reserva entra na parte **Investido**, de qualquer tipo.

### A recarga

- É uma **transferência com categoria** de despesa. Só ela tem uma: sem categoria, uma transferência para uma conta fora do patrimônio é recusada, e com categoria, qualquer outra também (`400`).
- Conta como despesa na data dela, por inteiro, em todos os totais: Visão geral, Transações, Categorias, metas, calendário e análise. O patrimônio cai junto, então a variação dele continua igual a receitas menos despesas.
- O dinheiro não sai da conta por transferência, nem para outra conta fora do patrimônio. Uma recarga errada é excluída.

### O que se lança na conta

Despesas numa conta fora do patrimônio, como as passagens, só mudam o saldo dela. Aparecem na lista e no dia do calendário, mas não somam em nenhum total.

Receitas são recusadas (`400`), ao lançar e ao editar: o dinheiro só entra pela recarga ou pelo saldo inicial. As que foram lançadas antes dessa regra continuam sem somar e podem ser excluídas, movidas para outra conta ou viradas em despesa. Uma recarga paga por outra pessoa ou pela empresa ainda não tem registro próprio.

Empréstimos, reembolsos, planejados e o simulador recusam a conta.

### Mudar depois

Entre disponível e só patrimônio, a qualquer momento, com o efeito sobre os meses passados que a ADR 0037 já tinha. Entrar ou sair de fora do patrimônio, só sem lançamentos nem planejados (`409`): as despesas passadas deixariam de bater.

### Contas que já existem

A V20 dá a cada uma o tratamento que ela já tinha. Nenhuma vai para fora do patrimônio, e nenhum número muda. `counts_as_available` continua preenchida, para a versão anterior da API funcionar durante a publicação; uma migração posterior pode apagá-la.

## Alternativas descartadas

- **Um tipo "Vale-transporte":** serviria a um caso só.
- **Dois parâmetros independentes** (disponível e patrimônio): permitiriam "disponível, mas fora do patrimônio", que não faz sentido.
- **Manter o cartão no patrimônio e contar as passagens:** o dinheiro não pode ser recuperado, e um saldo parado inflaria o patrimônio.
- **Um tipo novo de movimentação para a recarga:** a transferência já tem as duas linhas, a exclusão e a tela. A categoria basta para distingui-la.
- **Debitar as passagens automaticamente:** o usuário prefere lançá-las como despesas da conta.

## Consequências

- Toda soma nova de receitas ou despesas precisa incluir as recargas e ignorar as contas fora do patrimônio. `OutsideAccountIntegrationTest` compara todas as telas depois de uma recarga e de passagens.
- A categoria Transporte mostra a recarga inteira no mês dela, e não as passagens.
- O saldo inicial de uma conta fora do patrimônio não conta como despesa.
- Uma recarga não pode ser planejada. Para a previsão contá-la, planeja-se uma despesa no banco e pula-se a ocorrência ao recarregar; lançar as duas conta em dobro.
- A categoria de uma recarga não muda depois: é preciso excluí-la e registrar de novo.
- O Finno ainda não calcula quanto falta recarregar.

## Referências

- Migração: `backend/src/main/resources/db/migration/V20__wealth_treatment.sql`
- Regras: `AccountService`, `TransferService` e as somas em `MovementRepository`, `LedgerEntryRepository` e `MovementSearchImpl`
- Telas: `AccountForm`, `TransferForm` e a lista de Transações
- Testes: `OutsideAccountIntegrationTest`, `WealthTreatmentMigrationTest` e `outsideAccount.test.tsx`
