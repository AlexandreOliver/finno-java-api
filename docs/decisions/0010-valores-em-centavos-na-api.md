# ADR 0010: Valores monetários em centavos inteiros na API

- Status: Adotada

## Contexto

A [ADR 0002](0002-money-value-objects.md) define que os valores são persistidos em centavos e encapsulados pelo value object `Money`. Ela não definia o formato no JSON. Na prática, os DTOs expunham `BigDecimal` em reais (`"amount": 120.50`), e cada serviço convertia de reais para centavos e de volta.

Isso trazia três problemas:

- números decimais em JSON viram ponto flutuante no JavaScript, que não representa todos os valores com exatidão;
- o frontend já trabalha em centavos (`amountCents` no contrato de `features/finance`) e teria de converter nas duas direções;
- a mesma conversão estava repetida em vários serviços.

## Decisão

- **Todo valor monetário trafega na API como centavos inteiros**, nas requisições e nas respostas. O nome do campo termina em `Cents`:
  - `openingBalanceCents` e `balanceCents` nas contas;
  - `amountCents` nas movimentações e nas transferências.
- **Faixa:** a de um inteiro de 32 bits, a mesma das colunas do banco. Valores de movimentação e de transferência devem ser positivos (`@Positive`). Saldos podem ser negativos.
- **Decimais são recusados, não truncados.** Por padrão, o Jackson aceita `23.50` num campo inteiro e grava `23`, o que transformaria um cliente que ainda envia reais num erro silencioso. A propriedade `spring.jackson.deserialization.accept-float-as-int=false` faz esses valores responderem `400`. O `MoneyJsonContractTest` cobre essa regra.
- **`Money` continua sendo o value object do domínio** para regras e cálculos, como a ADR 0002 define. Os serviços passam os centavos direto entre o DTO e a entidade, sem passar por reais.
- **Formatar em reais é tarefa de quem exibe.** No frontend, isso é feito por `formatBRL` em `shared/lib/format.ts`.

## Alternativas descartadas

- **Manter decimais em reais.** Continua sujeito a imprecisão de ponto flutuante no cliente e obriga a converter nos dois lados.
- **Decimal como texto (`"120.50"`).** É exato, mas obriga todo cliente a interpretar texto e ainda converter para centavos para fazer contas.
- **Aceitar os dois formatos durante uma transição.** Não há clientes em produção, e a ambiguidade de formato seria uma fonte de bugs.

## Consequências

- O contrato muda de forma incompatível. Os clientes do frontend em `features/*/api/` foram atualizados; as telas ainda usam dados de exemplo e não foram afetadas.
- Um cliente que envie reais recebe `400` em vez de gravar um valor errado.
- Para mostrar um valor, o cliente divide por 100 e formata. Para enviar, converte o texto digitado em centavos, como `parseAmountToCents` faz no frontend.

## Referências

- [ADR 0002: Valores monetários em Value Object](0002-money-value-objects.md)
- Teste do contrato: `backend/src/test/java/api/financas/MoneyJsonContractTest.java`
- Configuração: `backend/src/main/resources/application.properties`
