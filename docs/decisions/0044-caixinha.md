# ADR 0044: Caixinha, um tipo de conta para dinheiro com destino

- Status: Adotada
- Acrescenta um tipo aos da [ADR 0009](0009-contas-como-locais-de-dinheiro.md) e abre uma exceção na [ADR 0015](0015-edicao-e-exclusao-de-contas.md), em que o tipo não mudava.

## Contexto

O cartão de transporte ([ADR 0043](0043-tratamento-das-contas.md)) era cadastrado como "Banco", que o descreve mal. O usuário pediu um tipo pensado como uma "caixinha": dinheiro separado para um fim.

## Decisão

- O tipo `POT` aparece como **Caixinha**, ao lado de Banco e Espécie. A instituição é opcional.
- Uma caixinha é **Só patrimônio**, para o dinheiro que se pode pegar de volta, como o de uma viagem, ou **Fora do patrimônio**, para o que não volta, como o do cartão de transporte. Nunca é disponível, porque o dinheiro já tem destino (`400` e `CHECK`).
- A opção é sempre escolhida, sem padrão: fora do patrimônio não pode ser trocada depois do primeiro lançamento.
- Uma conta de banco ou espécie pode **virar caixinha** na edição, com os lançamentos e o tratamento que tem. Se for disponível, é preciso escolher uma das duas opções. Entrar em fora do patrimônio continua recusado com lançamentos ou planejados (`409`).
- Nenhuma outra troca de tipo é aceita, nem a volta da caixinha.
- Cada tipo ganha um ícone no formulário e nas listas de contas.

Os cálculos não mudam: dependem do tratamento, não do tipo.

## Alternativas descartadas

- **Um tipo "Cartão de transporte":** serviria a um caso só.
- **Recriar a conta para trocar o tipo:** perderia os lançamentos.
- **Trocar entre quaisquer tipos:** cartão, investimento e empréstimos têm regras próprias, como fatura e disponibilidade.

## Consequências

- Uma caixinha só patrimônio que não é reserva entra na parte **Investido**, como as outras contas desse tratamento. O resumo de Contas mostra à parte quanto há em caixinhas.
- Uma página aberta com a versão anterior do frontend não reconhece o tipo e precisa ser recarregada.

## Referências

- Migração: `backend/src/main/resources/db/migration/V21__account_pot.sql`
- Regras: `AccountService`
- Telas: `AccountForm`, `AccountTypeIcon` e `BalanceSummary`
- Testes: `OutsideAccountIntegrationTest` e `potAccount.test.tsx`
