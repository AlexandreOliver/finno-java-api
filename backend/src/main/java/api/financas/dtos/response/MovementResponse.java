package api.financas.dtos.response;

import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Um item da lista unificada (ADR 0021). Receitas e despesas preenchem a conta e a categoria;
 * transferências preenchem a origem e o destino. Os campos do outro tipo vêm {@code null}.
 *
 * @param amountCents valor nominal, positivo; o sentido vem de {@code type} e das contas
 * @param occurredAt  data e hora local, como {@code paidAt} e {@code executedAt} nas outras rotas
 */
public record MovementResponse(
    UUID id,
    MovementKind type,
    String description,
    int amountCents,
    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm")
    LocalDateTime occurredAt,
    String timeZone,
    UUID accountId,
    String accountLabel,
    AccountType accountType,
    UUID categoryId,
    String categoryLabel,
    UUID sourceAccountId,
    String sourceAccountLabel,
    AccountType sourceAccountType,
    UUID targetAccountId,
    String targetAccountLabel,
    AccountType targetAccountType
) { }
