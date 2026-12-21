# ADR 0008: Categorias do sistema e do usuário

- Status: Adotada

## Contexto

Toda movimentação tem uma categoria obrigatória ([ADR 0003](0003-expenses-and-revenues.md)). Até aqui, `POST` e `PUT /api/v1/transactions` recebiam o nome da categoria (`categoryLabel`) e a criavam se ela não existisse. Isso causava três problemas:

- erros de digitação viravam categorias novas ("Mercado" e "mercado ");
- a tabela `categories` não tinha dono, então uma categoria criada por um usuário aparecia para todos;
- não havia como listar as categorias, nem saber se uma categoria é de receita ou de despesa. O frontend precisa disso para montar o select e os filtros ([rotas e dados pendentes](../api/rotas-pendentes.md)).

## Decisão

- **Modelo híbrido.** `categories.owner_id` é opcional. Sem dono, a categoria é **do sistema**: criada por migração e visível para todos. Com dono, só existe para aquele usuário.
- **Tipo da categoria.** A coluna `applies_to` (`ENTRADA` ou `SAIDA`) diz em que tipo de movimentação a categoria pode ser usada. Uma movimentação com categoria do outro tipo é recusada com `400`.
- **Escolha por id.** A movimentação recebe `categoryId` no lugar de `categoryLabel`, e a API não cria mais categorias de forma implícita. A categoria precisa ser do sistema ou do próprio usuário: a de outro usuário é tratada como inexistente (`404`), como já acontece com as contas.
- **Rotas.**
  - `GET /api/v1/categories` lista as categorias do sistema e as do usuário. O campo `custom` diz quais são do usuário.
  - `POST /api/v1/categories` cria uma categoria do usuário com `label`, `description` e `appliesTo`.
  - `DELETE /api/v1/categories/{id}` exclui uma categoria do usuário.
- **Nome único.** O nome é normalizado (sem espaços nas pontas e sem espaços repetidos) e comparado sem diferenciar maiúsculas. Ele não pode repetir o de uma categoria do sistema nem o de outra do mesmo usuário; nesse caso a resposta é `409`. Usuários diferentes podem ter categorias com o mesmo nome. O banco garante a unicidade com dois índices parciais (entre as do sistema e entre as de cada usuário). O serviço verifica o choque entre uma categoria do usuário e uma do sistema, e transforma uma violação do índice causada por requisições simultâneas em `409`.
- **Exclusão.** Só categorias do usuário e sem uso podem ser excluídas. Categoria do sistema responde `403`, e categoria usada por alguma movimentação responde `409`. Não há edição nesta etapa.
- **Categorias iniciais do sistema:** Salário e Renda extra (receitas); Moradia, Alimentação, Transporte, Contas, Saúde, Lazer e Outros (despesas).
- **Descrição mantida e obrigatória.** `description` (de 2 a 200 caracteres) explica o que a categoria abrange, o que ajuda a escolher entre categorias parecidas. Ela é normalizada como o nome, mas não precisa ser única. As categorias do sistema têm descrições próprias.
- **Cor.** A cor de cada categoria continua sendo resolvida no frontend.

## Alternativas descartadas

- **Só categorias globais.** É mais simples, mas o usuário não poderia criar as próprias.
- **Só categorias por usuário.** Cada usuário novo precisaria receber uma cópia das categorias padrão, e mudar a lista padrão exigiria atualizar todas as cópias.
- **Manter a criação por texto.** Continuaria gerando duplicatas por erro de digitação e deixaria o select sem uma lista confiável.
- **Permitir o mesmo nome em tipos diferentes** (por exemplo, "Outros" de receita e de despesa). Foi descartado para manter uma regra única e simples: o nome não se repete entre as categorias visíveis ao usuário.

## Consequências

- A migração `V8` apaga as categorias antigas e, com elas, as movimentações e transferências existentes, e zera os saldos. Isso só foi aceitável porque todos os dados do banco eram fictícios. O seed de demonstração passa a usar as categorias do sistema; num banco onde o usuário demo já existia, ele fica sem movimentações até ser recriado.
- Clientes da API precisam enviar `categoryId`. A resposta da movimentação continua trazendo `categoryId` e `categoryLabel`.
- Excluir uma categoria em uso exige antes mover ou excluir suas movimentações. Uma política geral de exclusão (rascunho em `inProgress/deletion-policy.md`) pode rever isso.
- Ainda não é possível renomear categorias nem trocar o tipo delas.

## Referências

- Entidade: [Category](../Entities/Category.md)
- Migração: `backend/src/main/resources/db/migration/V4__categories.sql` (consolidada na [ADR 0018](0018-migracoes-consolidadas.md))
- Serviço: `backend/src/main/java/api/financas/services/CategoryService.java`
- Controller: `backend/src/main/java/api/financas/controllers/CategoryController.java`
