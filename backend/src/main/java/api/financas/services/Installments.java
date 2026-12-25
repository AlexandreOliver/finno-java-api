package api.financas.services;

import api.financas.entity.AccountEntity;
import api.financas.entity.MovementEntity;
import api.financas.enums.AccountType;
import api.financas.enums.TransactionType;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/**
 * Compras parceladas no cartão (ADR 0025): uma movimentação com uma linha por parcela. A parcela
 * {@code k} (a partir de 0) tem a data da compra mais {@code k} meses; num mês mais curto, o dia
 * vira o último do mês. O valor é dividido em partes iguais, e os centavos que sobram vão para a
 * primeira parcela.
 */
final class Installments {
  static final int MAX = 48;

  private Installments() {
  }

  /** Número de parcelas do pedido: 1 quando não informado. Mais de uma só em despesa no cartão. */
  static int countOf(Integer requested, TransactionType type, AccountEntity account, int amountCents) {
    int count = requested == null ? 1 : requested;
    if (count < 1 || count > MAX) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O número de parcelas vai de 1 a " + MAX + ".");
    }
    if (count > 1 && (type != TransactionType.SAIDA || account.getType() != AccountType.CREDIT_CARD)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Só despesas no cartão de crédito podem ser parceladas.");
    }
    if (count > amountCents) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cada parcela precisa ter pelo menos um centavo.");
    }
    return count;
  }

  /** Acrescenta as linhas das parcelas, já com o sinal, a partir da data do cabeçalho. */
  static void addEntries(MovementEntity movement, AccountEntity account, int signedTotal, int count) {
    int sign = Integer.signum(signedTotal);
    int total = Math.abs(signedTotal);
    int part = total / count;
    int remainder = total % count;
    for (int k = 0; k < count; k++) {
      int amount = part + (k == 0 ? remainder : 0);
      movement.addEntry(account, sign * amount, movement.getOccurredAt().plusMonths(k));
    }
  }
}
