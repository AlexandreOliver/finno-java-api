# ADR 0006: Exclusão permanente de movimentações

- Status: Adotada

## Contexto

O CRUD de movimentações precisa definir o efeito da exclusão sobre o histórico financeiro e os saldos das contas. Uma movimentação já altera o saldo da conta; removê-la sem reverter esse efeito deixaria o saldo inconsistente.

## Decisão

- A exclusão via `DELETE /api/v1/transactions/{id}` remove a movimentação permanentemente.
- A operação reverte o efeito da movimentação no saldo da conta na mesma transação de banco de dados.
- A edição também reverte o efeito anterior antes de aplicar os novos dados, incluindo quando a movimentação muda de conta, valor ou tipo.
- O frontend exige confirmação antes de excluir.

## Consequências

- O saldo permanece consistente com as movimentações criadas, editadas ou excluídas por esta API.
- Uma movimentação removida não pode ser recuperada; não há trilha de auditoria ou lixeira.
- Uma futura política geral de retenção de dados ou requisitos de auditoria poderá substituir esta decisão por cancelamento/estorno ou exclusão lógica.
