package api.financas.dtos.response;

import api.financas.enums.AccountType;
import api.financas.enums.OccurrenceStatus;
import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Uma ocorrência de um planejado numa data (ADR 0026), com os dados do planejado para lançá-la.
 *
 * @param overdue             pendente com data anterior a hoje, no fuso de quem consulta
 * @param movementId          lançamento criado, quando lançada
 * @param realizedAmountCents valor do lançamento criado, que pode diferir do previsto
 */
public record PlannedOccurrenceResponse(
    UUID plannedItemId,
    LocalDate dueOn,
    String description,
    TransactionType type,
    int amountCents,
    UUID accountId,
    String accountLabel,
    AccountType accountType,
    UUID categoryId,
    String categoryLabel,
    PlannedFrequency frequency,
    int installments,
    OccurrenceStatus status,
    boolean overdue,
    UUID movementId,
    Integer realizedAmountCents
) { }
