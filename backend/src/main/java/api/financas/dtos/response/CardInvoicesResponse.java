package api.financas.dtos.response;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Faturas de um cartão de crédito (ADR 0025), calculadas a partir das linhas do livro-razão: nada
 * disto é guardado. Vêm da mais antiga para a mais nova.
 *
 * @param closingDay dia de fechamento do cartão
 * @param dueDay     dia de vencimento do cartão
 */
public record CardInvoicesResponse(UUID accountId, int closingDay, int dueDay, List<Invoice> invoices) {

  /** Situação da fatura no dia de hoje, no fuso de quem consulta. */
  public enum Status {
    /** Ainda recebe compras: fecha depois de hoje. */
    OPEN,
    /** Fecha depois da fatura aberta; por enquanto, só com parcelas. */
    FUTURE,
    /** Fechou e ainda falta pagar, mas não venceu. */
    CLOSED,
    /** Fechou, venceu e ainda falta pagar. */
    OVERDUE,
    /** Os pagamentos cobrem o total. */
    PAID
  }

  /**
   * @param month       mês em que a fatura fecha, como "2027-01"
   * @param totalCents  soma dos itens: o que a fatura cobra, positivo
   * @param paidCents   parte do total coberta pelos pagamentos, que quitam as faturas mais antigas primeiro
   */
  public record Invoice(
      String month,
      LocalDate closingOn,
      LocalDate dueOn,
      Status status,
      long totalCents,
      long paidCents,
      List<Item> items
  ) { }

  /**
   * Uma linha do cartão que entra na fatura: uma parcela, uma compra à vista, um estorno (valor
   * negativo) ou o saldo inicial devedor.
   *
   * @param movementId        movimentação da linha; nulo no saldo inicial
   * @param amountCents       quanto a linha soma à fatura; negativo num estorno
   * @param installmentNumber número da parcela, a partir de 1; 1 quando não é parcelada
   */
  public record Item(
      UUID movementId,
      String description,
      String categoryLabel,
      @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm")
      LocalDateTime occurredAt,
      long amountCents,
      int installmentNumber,
      int installmentCount
  ) { }
}
