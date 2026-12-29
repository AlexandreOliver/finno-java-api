package api.financas.dtos.response;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Um empréstimo a outra pessoa (ADR 0041).
 *
 * @param id               o da transferência para a conta "A receber"; {@code DELETE /transfers/{id}} o exclui
 * @param outstandingCents o que falta voltar; zero quando está quitado
 * @param settlements      devoluções e baixas, das mais antigas para as mais recentes
 */
public record LoanResponse(
    UUID id,
    String person,
    String description,
    int amountCents,
    int outstandingCents,
    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm")
    LocalDateTime lentAt,
    String timeZone,
    UUID accountId,
    String accountLabel,
    List<Settlement> settlements
) {
  public enum SettlementType {
    /** Dinheiro que voltou: uma transferência. */
    REPAYMENT,
    /** Dinheiro que não vai voltar: uma despesa. */
    WRITE_OFF
  }

  /**
   * @param id    o da movimentação: a devolução é excluída em {@code /transfers/{id}} e a baixa, em
   *              {@code /transactions/{id}}
   * @param label a conta que recebeu a devolução ou a categoria da baixa
   */
  public record Settlement(
      UUID id,
      SettlementType type,
      int amountCents,
      @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm")
      LocalDateTime occurredAt,
      String label
  ) { }
}
