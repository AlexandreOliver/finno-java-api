# ADR 0011: Data e hora local com fuso horário

- Status: Adotada

## Contexto

Movimentações (`paidAt`) e transferências (`executedAt`) guardavam só o dia. A API recebia uma data (`YYYY-MM-DD`), gravava o instante do início desse dia em `America/Sao_Paulo` e devolvia esse instante em UTC. Isso trazia três problemas:

- a hora em que a movimentação aconteceu se perdia, e ela ajuda a pessoa a identificar de onde saiu um lançamento;
- o fuso ficava fixo no servidor: a regra de data não futura e os filtros por período só faziam sentido para quem está em São Paulo;
- a resposta era um instante em UTC, e um navegador em outro fuso podia exibir o dia anterior.

## Decisão

- **Guardar a data e hora local em que aconteceu, mais o fuso IANA de quem registrou.**
  - `paid_at` e `executed_at` são `TIMESTAMP` sem fuso, com hora e minuto.
  - A nova coluna `time_zone` guarda o nome do fuso, como `America/Sao_Paulo`.
- **Contrato da API.**
  - As requisições enviam `paidAt` ou `executedAt` como `"2026-12-20T14:35"` e `timeZone` como `"America/Sao_Paulo"`.
  - As respostas devolvem os dois campos no mesmo formato, que é também o do campo `datetime-local` do navegador.
  - Segundos e frações recebidos são descartados.
- **Fuso como nome IANA, não como deslocamento.** O nome (`America/Sao_Paulo`, `UTC`) guarda as regras de horário de verão e diz de onde a pessoa estava. Deslocamentos como `-03:00`, ou nomes fora da base IANA, respondem `400`.
- **Não futura, comparando instantes.** A data e hora local é convertida para um instante no fuso informado e comparada com o agora. Há uma folga de 5 minutos para relógios de cliente e servidor levemente diferentes. Com isso, o servidor deixa de depender de um fuso fixo.
- **Filtros por período usam a data local.** `from` e `to` (`YYYY-MM-DD`, inclusivos) são comparados com a data local de cada lançamento: "dezembro" é dezembro no relógio de quem registrou. A ordenação também usa a data e hora local.
- **Exibição sem conversão.** Clientes mostram a hora local registrada, sem converter para o fuso de quem está vendo. No frontend, isso é feito por `formatLocalDateTime`.

## Alternativas descartadas

- **Guardar só o dia (`DATE`).** Perderia a hora, que foi o motivo da mudança.
- **Guardar só o instante (`TIMESTAMPTZ`), sem o fuso.** Perderia a hora local de quem registrou, e filtrar por mês exigiria converter cada linha para um fuso escolhido no momento da consulta.
- **Guardar o instante e o fuso.** Também é correto, mas os filtros por dia e mês, que são as consultas mais comuns, precisariam converter cada linha. Guardando a hora local, o instante continua podendo ser recalculado com o fuso quando precisar.
- **Deslocamento (`-03:00`) no lugar do nome do fuso.** Não guarda regras de horário de verão nem diz de onde a pessoa estava.
- **Comparar com o agora sem folga.** Recusaria lançamentos feitos "agora" sempre que o relógio do cliente estivesse um pouco adiantado.

## Consequências

- Duas movimentações de pessoas em fusos diferentes são ordenadas pela hora local, não pelo instante. Para um usuário que registra a partir de um único lugar, isso não faz diferença.
- Uma hora local que não existe por causa do horário de verão (por exemplo, 00:30 no dia em que o relógio pula para 01:00) é tratada pelo Java como a hora seguinte válida na regra de não futura. Ela é guardada como foi informada.
- A migração `V10` converteu os registros antigos para 00:00 local em `America/Sao_Paulo`. A hora original desses registros nunca foi guardada, e os dados eram fictícios.
- O campo `time_zone` fica disponível para relatórios futuros que precisem do instante exato.
- As telas do frontend ainda usam dados de exemplo com `paidAt` só com a data. O contrato de `features/finance` deve adotar data e hora com fuso quando as telas forem ligadas à API.

## Referências

- Migração: `backend/src/main/resources/db/migration/V5__transactions.sql` e `backend/src/main/resources/db/migration/V6__transfers.sql` (consolidada na [ADR 0018](0018-migracoes-consolidadas.md))
- Regras comuns: `backend/src/main/java/api/financas/services/OccurrenceTime.java`
- Teste do contrato JSON: `backend/src/test/java/api/financas/MoneyJsonContractTest.java`
- Frontend: `frontend/src/shared/lib/dateTime.ts`
