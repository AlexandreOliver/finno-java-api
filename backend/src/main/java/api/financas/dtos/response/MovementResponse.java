package api.financas.dtos.response;

import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Um item da lista unificada (ADR 0021). Receitas e despesas preenchem a conta e a categoria;
 * transferências preenchem a origem e o destino, e as recargas também a categoria (ADR 0043); reembolsos, só a conta. Os campos do outro tipo vêm {@code null}.
 *
 * @param amountCents valor nominal, positivo; o sentido vem de {@code type} e das contas. Numa compra
 *                    parcelada, o valor desta parcela (ADR 0025)
 * @param occurredAt  data e hora local, como {@code paidAt} e {@code executedAt} nas outras rotas.
 *                    Numa compra parcelada, a data desta parcela
 * @param counterparty a outra pessoa, num empréstimo e nas devoluções e baixas dele (ADR 0041); {@code null} nas demais
 * @param installment parcela que este item representa; {@code null} quando não é parcelada
 * @param refundedCents quanto deste item já foi reembolsado (ADR 0042); {@code amountCents} não o desconta
 * @param purchaseRefundedCents quanto da compra inteira já foi reembolsado
 * @param awaitingRefundCents quanto a compra inteira ainda aguarda de reembolso; zero sem a marca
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
    AccountType targetAccountType,
    String counterparty,
    Installment installment,
    int refundedCents,
    int purchaseRefundedCents,
    int awaitingRefundCents
) {
  /**
   * Uma parcela de uma compra no cartão (ADR 0025). Editar ou excluir um item parcelado vale para a
   * compra inteira, pelo {@code id} da movimentação.
   *
   * @param number           número da parcela, a partir de 1
   * @param count            total de parcelas
   * @param totalAmountCents valor da compra inteira
   * @param purchasedAt      data e hora local da compra, que é a da primeira parcela
   */
  public record Installment(
      int number,
      int count,
      int totalAmountCents,
      @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm")
      LocalDateTime purchasedAt
  ) { }
}
