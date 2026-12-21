# ADR 0018: Migrações consolidadas antes da produção

- Status: Adotada

## Contexto

O banco tinha 12 migrações Flyway, escritas conforme o modelo mudava. Uma mesma tabela aparecia em vários arquivos. `accounts`, por exemplo, era criada em `V2` e alterada em `V6`, `V9` e `V12`. Para entender o esquema de uma tabela era preciso ler a sequência inteira.

Várias migrações também convertiam dados que já existiam:
- apagavam categorias e movimentações antigas (`V8`);
- renomeavam contas repetidas (`V9`);
- convertiam datas para hora local (`V10`);
- calculavam o saldo inicial a partir dos lançamentos (`V12`).

Esses passos só faziam sentido para bancos locais com dados fictícios.

Nenhum banco de produção foi criado ainda: o banco da Neon está vazio ([ADR 0017](0017-ambientes-local-e-producao.md)). É o último momento em que o histórico pode ser reescrito sem migrar dados reais.

## Decisão

- **Uma migração por tabela**, em ordem de dependência das chaves estrangeiras:
  1. `V1__users.sql`
  2. `V2__refresh_tokens.sql`
  3. `V3__accounts.sql`
  4. `V4__categories.sql`, que também insere as categorias do sistema
  5. `V5__transactions.sql`
  6. `V6__transfers.sql`
- **O esquema final é o mesmo.** Colunas, tipos, nulidade, nomes de restrições e de índices, comentários e as categorias do sistema são idênticos aos das 12 migrações antigas. Só a ordem das colunas dentro de cada tabela mudou. A comparação foi feita pelo catálogo do PostgreSQL, com os dois históricos aplicados em bancos vazios.
- **Os passos de conversão de dados saíram.** Num banco vazio eles não têm o que converter. Os comentários que explicam regras (unicidade, índices, fusos) foram mantidos junto das tabelas, com a ADR de cada regra.
- **A partir do primeiro deploy em produção, as migrações não mudam mais.** Uma migração aplicada nunca é editada, renomeada nem apagada. Toda mudança de esquema entra como uma nova versão (`V7__...`), mesmo que altere uma tabela que já tem arquivo próprio.

## Alternativas descartadas

- **Manter as 12 migrações.** Funciona, mas cada mudança futura aumentaria a sequência a ler, e os passos de conversão de dados fictícios ficariam para sempre no histórico de produção.
- **Uma única migração com o esquema inteiro.** Reduziria ainda mais, mas misturaria tabelas sem relação num arquivo grande. Um arquivo por tabela deixa claro onde cada uma é definida.
- **Usar `baseline` do Flyway sobre os bancos existentes.** Serve para adotar o Flyway num banco que já está em produção. Aqui não há banco de produção, e os locais podem ser recriados.

## Consequências

- **Bancos locais criados com as migrações antigas precisam ser recriados.** O Flyway detecta que as migrações aplicadas mudaram e a API se recusa a subir ("Migration checksum mismatch"), sem alterar nada. Com o Docker: `docker compose down -v` e `docker compose up -d`. Os dados locais se perdem; o perfil `demo` cria os de exemplo de novo.
- **É preciso limpar o build uma vez.** Os arquivos antigos podem continuar em `backend/target/classes`, e o Flyway acusa versões repetidas. Rode `./mvnw clean` ou use "Rebuild Project" no IntelliJ.
- As ADRs anteriores continuam citando as migrações originais (`V8`, `V10`, `V12`) ao contar como cada mudança foi feita. Esses arquivos existem no histórico do git, e as referências de cada ADR apontam para o arquivo atual.
- Depois do primeiro deploy, consolidar de novo exigiria migrar dados reais. A regra acima evita isso.

## Referências

- Código: `backend/src/main/resources/db/migration/`
- [Ambientes e deploy](../deploy.md)
