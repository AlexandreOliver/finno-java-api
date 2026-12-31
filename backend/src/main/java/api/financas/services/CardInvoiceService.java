package api.financas.services;

import api.financas.dtos.response.CardInvoicesResponse;
import api.financas.dtos.response.CardInvoicesResponse.Invoice;
import api.financas.dtos.response.CardInvoicesResponse.Item;
import api.financas.dtos.response.CardInvoicesResponse.Status;
import api.financas.entity.AccountEntity;
import api.financas.entity.LedgerEntryEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.enums.MovementKind;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.LedgerEntryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

/**
 * Faturas do cartão (ADR 0025). Cada linha do cartão cai na fatura que fecha depois dela: uma
 * linha antes do dia de fechamento do seu mês fica na fatura desse mês; no dia do fechamento ou
 * depois, na do mês seguinte. Transferências para o cartão são pagamentos e quitam as faturas da
 * mais antiga para a mais nova, e o crédito de uma fatura com mais estornos que compras quita as seguintes.
 */
@Service
@RequiredArgsConstructor
public class CardInvoiceService {
  /** Faturas pagas que fecharam há mais do que isso não voltam na resposta. */
  private static final int PAID_MONTHS_SHOWN = 12;

  private final AccountRepository accountRepository;
  private final LedgerEntryRepository ledgerEntryRepository;

  @Transactional(readOnly = true)
  public CardInvoicesResponse invoices(UserEntity owner, UUID accountId, String timeZone) {
    ZoneId zone = OccurrenceTime.zone(timeZone);
    AccountEntity card = accountRepository.findById(accountId)
        .filter(account -> account.getOwner().getId().equals(owner.getId()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Local não encontrado."));
    if (card.getType() != AccountType.CREDIT_CARD) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Só cartões de crédito têm fatura.");
    }
    LocalDate today = LocalDate.now(zone);
    int closingDay = card.getClosingDay();
    int dueDay = card.getDueDay();

    Map<YearMonth, List<Item>> itemsByMonth = new TreeMap<>();
    long payments = 0;
    if (card.getOpeningBalance() < 0) {
      itemsByMonth.computeIfAbsent(invoiceMonth(card.getOpenedOn(), closingDay), month -> new ArrayList<>())
          .add(new Item(null, "Saldo inicial", null, card.getOpenedOn().atStartOfDay(), -card.getOpeningBalance(), 1, 1));
    } else {
      payments += card.getOpeningBalance();
    }
    for (LedgerEntryEntity entry : ledgerEntryRepository.findAllByAccountWithMovement(card.getId())) {
      MovementEntity movement = entry.getMovement();
      if (movement.getKind() == MovementKind.TRANSFERENCIA && entry.getAmount() > 0) {
        payments += entry.getAmount();
        continue;
      }
      boolean transfer = movement.getKind() == MovementKind.TRANSFERENCIA;
      itemsByMonth.computeIfAbsent(invoiceMonth(entry.getOccurredAt().toLocalDate(), closingDay), month -> new ArrayList<>())
          .add(new Item(
              movement.getId(),
              describe(movement),
              movement.getCategory() == null ? null : movement.getCategory().getLabel(),
              entry.getOccurredAt(),
              -entry.getAmount(),
              transfer ? 1 : movement.getEntries().indexOf(entry) + 1,
              movement.installmentCount()
          ));
    }
    // A fatura aberta aparece mesmo sem compras ainda.
    YearMonth openMonth = invoiceMonth(today, closingDay);
    itemsByMonth.computeIfAbsent(openMonth, month -> new ArrayList<>());

    List<Invoice> invoices = new ArrayList<>();
    long remainingPayments = payments;
    for (Map.Entry<YearMonth, List<Item>> group : itemsByMonth.entrySet()) {
      YearMonth month = group.getKey();
      long total = group.getValue().stream().mapToLong(Item::amountCents).sum();
      long paid = total <= 0 ? total : Math.min(total, remainingPayments);
      // O que os estornos passam das compras vira crédito para as faturas seguintes (ADR 0042).
      remainingPayments -= paid;
      LocalDate closingOn = dayOf(month, closingDay);
      LocalDate dueOn = dueDay > closingDay ? dayOf(month, dueDay) : dayOf(month.plusMonths(1), dueDay);
      Status status = month.equals(openMonth) ? Status.OPEN
          : month.isAfter(openMonth) ? Status.FUTURE
          : paid >= total ? Status.PAID
          : dueOn.isBefore(today) ? Status.OVERDUE
          : Status.CLOSED;
      boolean oldAndPaid = status == Status.PAID && month.isBefore(openMonth.minusMonths(PAID_MONTHS_SHOWN));
      if (!oldAndPaid) {
        invoices.add(new Invoice(month.toString(), closingOn, dueOn, status, total, paid, group.getValue()));
      }
    }
    return new CardInvoicesResponse(card.getId(), closingDay, dueDay, invoices);
  }

  /** Mês da fatura em que cai uma linha da data informada. */
  static YearMonth invoiceMonth(LocalDate date, int closingDay) {
    YearMonth month = YearMonth.from(date);
    return date.isBefore(dayOf(month, closingDay)) ? month : month.plusMonths(1);
  }

  /** O dia do mês; num mês mais curto, o último dia. */
  static LocalDate dayOf(YearMonth month, int day) {
    return month.atDay(Math.min(day, month.lengthOfMonth()));
  }

  private static String describe(MovementEntity movement) {
    if (movement.getKind() == MovementKind.REEMBOLSO) {
      return "Reembolso de " + movement.getDescription();
    }
    if (movement.getKind() != MovementKind.TRANSFERENCIA) {
      return movement.getDescription();
    }
    if (movement.getCounterparty() != null) {
      return "Empréstimo a " + movement.getCounterparty();
    }
    return movement.getDescription() == null ? "Transferência" : movement.getDescription();
  }
}
