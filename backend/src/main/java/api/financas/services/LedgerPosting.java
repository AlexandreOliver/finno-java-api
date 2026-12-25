package api.financas.services;

import api.financas.entity.AccountEntity;
import api.financas.entity.LedgerEntryEntity;
import api.financas.entity.MovementEntity;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/**
 * Mantém o saldo guardado de cada conta igual ao saldo inicial mais a soma das suas linhas
 * (ADR 0020). Toda gravação no livro-razão passa por aqui: lançar aplica as linhas nos saldos,
 * estornar desfaz. As contas já devem estar travadas pelo chamador, sempre na ordem do id.
 */
final class LedgerPosting {
  private LedgerPosting() {
  }

  /** Soma cada linha ao saldo da sua conta. */
  static void post(MovementEntity movement, Map<UUID, AccountEntity> lockedAccounts) {
    apply(movement, lockedAccounts, 1);
  }

  /** Desfaz o efeito das linhas, antes de alterá-las ou de excluir a movimentação. */
  static void reverse(MovementEntity movement, Map<UUID, AccountEntity> lockedAccounts) {
    apply(movement, lockedAccounts, -1);
  }

  private static void apply(MovementEntity movement, Map<UUID, AccountEntity> lockedAccounts, int sign) {
    for (LedgerEntryEntity entry : movement.getEntries()) {
      AccountEntity account = lockedAccounts.get(entry.getAccount().getId());
      if (account == null) {
        throw new IllegalStateException("A conta " + entry.getAccount().getId() + " não foi travada antes do lançamento.");
      }
      changeBalance(account, sign * entry.getAmount());
    }
  }

  private static void changeBalance(AccountEntity account, int delta) {
    try {
      account.setBalance(Math.addExact(account.getBalance(), delta));
    } catch (ArithmeticException exception) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "O saldo excede o limite suportado.");
    }
    account.setUpdatedAt(Instant.now());
  }
}
