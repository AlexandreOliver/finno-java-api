package api.financas.services;

import api.financas.dtos.request.MovementSearchRequest;
import api.financas.dtos.response.MovementPageResponse;
import api.financas.dtos.response.MovementResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.LedgerEntryEntity;
import api.financas.entity.MovementEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.MovementKind;
import api.financas.persistence.MovementFilter;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.MovementTotals;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;

/**
 * Lista unificada de receitas, despesas e transferências, numa só paginação (ADR 0021). Só lê:
 * cadastro, edição e exclusão continuam em {@link TransactionService} e {@link TransferService}.
 */
@Service
@RequiredArgsConstructor
public class MovementService {
  private final MovementRepository movementRepository;

  /**
   * Os filtros se combinam com "e". Conta ou categoria de outro
   * usuário não geram erro: apenas não encontram nada.
   */
  @Transactional(readOnly = true)
  public MovementPageResponse findPage(UserEntity owner, MovementSearchRequest request) {
    OccurrenceTime.requireOrderedPeriod(request.from(), request.to());
    int page = SearchParams.pageOf(request.page());
    int size = SearchParams.sizeOf(request.size());
    // Parcelas de meses futuros ainda não aconteceram e ficam fora da lista (ADR 0025). Se quem consulta não
    // informa o fuso, o mês corrente é o do fuso mais adiantado, para nunca esconder o mês de alguém.
    ZoneId zone = request.timeZone() == null ? ZoneOffset.MAX : OccurrenceTime.zone(request.timeZone());
    LocalDateTime firstFutureMonth = YearMonth.now(zone).plusMonths(1).atDay(1).atStartOfDay();
    LocalDateTime requestedEnd = OccurrenceTime.endExclusiveOf(request.to());
    MovementFilter filter = new MovementFilter(
        owner.getId(),
        OccurrenceTime.startOf(request.from()),
        requestedEnd.isBefore(firstFutureMonth) ? requestedEnd : firstFutureMonth,
        request.type(),
        request.accountIds(),
        request.categoryId(),
        SearchParams.searchOf(request.q()),
        request.awaitingRefund()
    );

    MovementTotals totals = movementRepository.summarize(filter);
    long offset = (long) page * size;
    List<MovementResponse> items = offset >= totals.count()
        ? List.of()
        : movementRepository.findPage(filter, (int) offset, size)
            .stream()
            .map(MovementService::toResponse)
            .toList();

    return new MovementPageResponse(
        items,
        page,
        size,
        totals.count(),
        (int) ((totals.count() + size - 1) / size),
        totals.revenueCents(),
        totals.expenseCents(),
        totals.transfersCents(),
        totals.refundsCents()
    );
  }

  static MovementResponse toResponse(LedgerEntryEntity item) {
    MovementEntity movement = item.getMovement();
    if (movement.getKind() == MovementKind.TRANSFERENCIA) {
      AccountEntity source = entryWithSign(movement, -1).getAccount();
      AccountEntity target = entryWithSign(movement, 1).getAccount();
      return new MovementResponse(
          movement.getId(), movement.getKind(), movement.getDescription(), movement.getAmount(),
          movement.getOccurredAt(), movement.getTimeZone(),
          null, null, null,
          movement.getCategory() == null ? null : movement.getCategory().getId(),
          movement.getCategory() == null ? null : movement.getCategory().getLabel(),
          source.getId(), source.getLabel(), source.getType(),
          target.getId(), target.getLabel(), target.getType(),
          movement.getCounterparty(),
          null,
          0, 0, 0
      );
    }
    AccountEntity account = item.getAccount();
    CategoryEntity category = movement.getCategory();
    int count = movement.installmentCount();
    MovementResponse.Installment installment = count == 1
        ? null
        : new MovementResponse.Installment(
            movement.getEntries().indexOf(item) + 1, count, movement.getAmount(), movement.getOccurredAt());
    return new MovementResponse(
        movement.getId(), movement.getKind(), movement.getDescription(), Math.abs(item.getAmount()),
        item.getOccurredAt(), movement.getTimeZone(),
        account.getId(), account.getLabel(), account.getType(),
        category == null ? null : category.getId(), category == null ? null : category.getLabel(),
        null, null, null,
        null, null, null,
        movement.getCounterparty(),
        installment,
        item.getRefunded(), movement.refundedAmount(), movement.awaitedRefund()
    );
  }

  private static LedgerEntryEntity entryWithSign(MovementEntity transfer, int sign) {
    return transfer.getEntries().stream()
        .filter(entry -> Integer.signum(entry.getAmount()) == sign)
        .findFirst()
        .orElseThrow(() -> new IllegalStateException("Transferência " + transfer.getId() + " sem as duas linhas."));
  }
}
