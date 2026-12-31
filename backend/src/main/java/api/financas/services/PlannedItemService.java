package api.financas.services;

import api.financas.dtos.request.SavePlannedItemRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.response.PlannedItemResponse;
import api.financas.dtos.response.PlannedOccurrenceResponse;
import api.financas.dtos.response.TransactionResponse;
import api.financas.entity.AccountEntity;
import api.financas.entity.CategoryEntity;
import api.financas.entity.PlannedItemEntity;
import api.financas.entity.PlannedOccurrenceEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.OccurrenceStatus;
import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;
import api.financas.persistence.AccountRepository;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.PlannedItemRepository;
import api.financas.persistence.PlannedOccurrenceRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Receitas e despesas planejadas (ADR 0026). Ficam fora do livro-razão: um planejado é uma regra,
 * as ocorrências são calculadas, e só o que se faz com cada uma é guardado. Lançar uma ocorrência
 * cria um lançamento comum, pelo {@link TransactionService}.
 */
@Service
@RequiredArgsConstructor
public class PlannedItemService {
  /** Maior intervalo de meses numa consulta de ocorrências. */
  static final int MAX_MONTHS = 24;

  private final PlannedItemRepository plannedItemRepository;
  private final PlannedOccurrenceRepository occurrenceRepository;
  private final AccountRepository accountRepository;
  private final CategoryRepository categoryRepository;
  private final MovementRepository movementRepository;
  private final TransactionService transactionService;

  @Transactional(readOnly = true)
  public List<PlannedItemResponse> findAll(UserEntity owner) {
    return plannedItemRepository.findAllOwned(owner.getId()).stream().map(PlannedItemService::toResponse).toList();
  }

  @Transactional
  public PlannedItemResponse create(UserEntity owner, SavePlannedItemRequest request) {
    PlannedItemEntity item = new PlannedItemEntity();
    item.setOwner(owner);
    item.setCreatedAt(Instant.now());
    apply(owner, item, request);
    return toResponse(plannedItemRepository.save(item));
  }

  /**
   * Muda a regra. As ocorrências puladas que deixam de existir são esquecidas; as lançadas ficam,
   * porque o lançamento aconteceu.
   */
  @Transactional
  public PlannedItemResponse update(UserEntity owner, UUID id, SavePlannedItemRequest request) {
    PlannedItemEntity item = findOwned(owner, id);
    apply(owner, item, request);
    for (PlannedOccurrenceEntity occurrence : occurrenceRepository.findAllByPlannedItem_Id(id)) {
      if (occurrence.getStatus() == OccurrenceStatus.SKIPPED && !PlannedSchedule.occursOn(item, occurrence.getDueOn())) {
        occurrenceRepository.delete(occurrence);
      }
    }
    return toResponse(plannedItemRepository.save(item));
  }

  /** Exclui o planejado e o registro das ocorrências; os lançamentos criados continuam. */
  @Transactional
  public void delete(UserEntity owner, UUID id) {
    PlannedItemEntity item = findOwned(owner, id);
    occurrenceRepository.deleteAll(occurrenceRepository.findAllByPlannedItem_Id(id));
    plannedItemRepository.delete(item);
  }

  /**
   * Ocorrências dos planejados entre os meses, inclusive, em ordem de data. Num planejado que conta
   * a partir do cadastro ({@code includePast} falso), as datas anteriores ao cadastro não aparecem.
   */
  @Transactional(readOnly = true)
  public List<PlannedOccurrenceResponse> occurrences(UserEntity owner, YearMonth from, YearMonth to, String timeZone) {
    ZoneId zone = OccurrenceTime.zone(timeZone);
    if (from == null || to == null || to.isBefore(from) || from.plusMonths(MAX_MONTHS - 1).isBefore(to)) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Informe de 1 a " + MAX_MONTHS + " meses, com o início antes do fim."
      );
    }
    LocalDate start = from.atDay(1);
    LocalDate end = to.atEndOfMonth();
    LocalDate today = LocalDate.now(zone);

    Map<UUID, Map<LocalDate, PlannedOccurrenceEntity>> records = new HashMap<>();
    for (PlannedOccurrenceEntity occurrence : occurrenceRepository.findOwnedBetween(owner.getId(), start, end)) {
      records.computeIfAbsent(occurrence.getPlannedItem().getId(), key -> new HashMap<>())
          .put(occurrence.getDueOn(), occurrence);
    }

    List<PlannedOccurrenceResponse> result = new ArrayList<>();
    for (PlannedItemEntity item : plannedItemRepository.findAllOwned(owner.getId())) {
      Map<LocalDate, PlannedOccurrenceEntity> byDate = records.getOrDefault(item.getId(), Map.of());
      LocalDate visibleFrom = firstVisibleDay(item, zone);
      List<LocalDate> dates = new ArrayList<>(PlannedSchedule.between(item, start.isBefore(visibleFrom) ? visibleFrom : start, end));
      // Uma lançada continua aparecendo mesmo que a regra tenha mudado depois.
      byDate.keySet().stream().filter(date -> !dates.contains(date)).forEach(dates::add);
      for (LocalDate date : dates) {
        result.add(toOccurrence(item, date, byDate.get(date), today));
      }
    }
    result.sort(Comparator.comparing(PlannedOccurrenceResponse::dueOn)
        .thenComparing(PlannedOccurrenceResponse::description, String.CASE_INSENSITIVE_ORDER));
    return result;
  }

  /**
   * Valor de um planejado pendente que cai numa data: a ocorrência inteira ou uma das parcelas.
   * {@code installments} é o número de parcelas da compra (1 quando não é parcelada) e
   * {@code installment}, qual delas cai na data, a partir de 1. {@code recurring} diz se o planejado se
   * repete (mensal ou anual).
   */
  public record PendingAmount(TransactionType type, UUID categoryId, LocalDate date, int amountCents,
                              UUID accountId, int installments, int installment, String description,
                              String categoryLabel, boolean recurring) { }

  /**
   * Valores dos planejados pendentes entre as datas, inclusive, para as metas (ADR 0027). Uma compra
   * planejada parcelada conta cada parcela no mês dela, como a compra lançada (ADR 0025), por isso
   * uma ocorrência de meses antes ainda pode ter parcelas no período.
   */
  @Transactional(readOnly = true)
  public List<PendingAmount> pendingAmounts(UserEntity owner, LocalDate from, LocalDate to, String timeZone) {
    ZoneId zone = OccurrenceTime.zone(timeZone);
    Map<UUID, List<LocalDate>> recorded = new HashMap<>();
    for (PlannedOccurrenceEntity occurrence
        : occurrenceRepository.findOwnedBetween(owner.getId(), from.minusMonths(Installments.MAX), to)) {
      recorded.computeIfAbsent(occurrence.getPlannedItem().getId(), key -> new ArrayList<>()).add(occurrence.getDueOn());
    }
    List<PendingAmount> result = new ArrayList<>();
    for (PlannedItemEntity item : plannedItemRepository.findAllOwned(owner.getId())) {
      int count = item.getInstallments();
      LocalDate visibleFrom = firstVisibleDay(item, zone);
      LocalDate earliest = from.minusMonths(count - 1L);
      List<LocalDate> done = recorded.getOrDefault(item.getId(), List.of());
      for (LocalDate dueOn : PlannedSchedule.between(item, earliest.isBefore(visibleFrom) ? visibleFrom : earliest, to)) {
        if (done.contains(dueOn)) {
          continue;
        }
        int part = item.getAmount() / count;
        int remainder = item.getAmount() % count;
        for (int k = 0; k < count; k++) {
          LocalDate date = dueOn.plusMonths(k);
          if (!date.isBefore(from) && !date.isAfter(to)) {
            result.add(new PendingAmount(
                item.getKind(), item.getCategory().getId(), date, part + (k == 0 ? remainder : 0),
                item.getAccount().getId(), count, k + 1, item.getDescription(), item.getCategory().getLabel(),
                item.getFrequency() != PlannedFrequency.ONCE
            ));
          }
        }
      }
    }
    return result;
  }

  /**
   * Lança a ocorrência: cria o lançamento com os dados enviados (o valor e a data podem diferir do
   * previsto) e a marca como lançada. O tipo deve ser o do planejado.
   */
  @Transactional
  public PlannedOccurrenceResponse realize(
      UserEntity owner, UUID id, LocalDate dueOn, String timeZone, SaveTransactionRequest request
  ) {
    PlannedItemEntity item = findOwned(owner, id);
    requirePendingOccurrence(item, dueOn, timeZone);
    if (request.type() != item.getKind()) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          item.getKind() == TransactionType.ENTRADA ? "Este planejado é uma receita." : "Este planejado é uma despesa."
      );
    }
    TransactionResponse transaction = transactionService.create(owner, request);
    PlannedOccurrenceEntity occurrence = newOccurrence(item, dueOn, OccurrenceStatus.REALIZED);
    occurrence.setMovement(movementRepository.getReferenceById(transaction.id()));
    occurrenceRepository.save(occurrence);
    return toOccurrence(item, dueOn, OccurrenceStatus.REALIZED, false, transaction.id(), transaction.amountCents());
  }

  /** Marca a ocorrência como pulada: não vai acontecer. */
  @Transactional
  public PlannedOccurrenceResponse skip(UserEntity owner, UUID id, LocalDate dueOn, String timeZone) {
    PlannedItemEntity item = findOwned(owner, id);
    requirePendingOccurrence(item, dueOn, timeZone);
    occurrenceRepository.save(newOccurrence(item, dueOn, OccurrenceStatus.SKIPPED));
    return toOccurrence(item, dueOn, OccurrenceStatus.SKIPPED, false, null, null);
  }

  /**
   * Desfaz o pulo: a ocorrência volta a ficar pendente. Uma lançada volta a ficar pendente quando o
   * lançamento é excluído.
   */
  @Transactional
  public void reopen(UserEntity owner, UUID id, LocalDate dueOn) {
    PlannedItemEntity item = findOwned(owner, id);
    PlannedOccurrenceEntity occurrence = occurrenceRepository.findByPlannedItem_IdAndDueOn(item.getId(), dueOn)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Esta ocorrência já está pendente."));
    if (occurrence.getStatus() == OccurrenceStatus.REALIZED) {
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Esta ocorrência foi lançada. Exclua o lançamento para que ela volte a ficar pendente."
      );
    }
    occurrenceRepository.delete(occurrence);
  }

  private void requirePendingOccurrence(PlannedItemEntity item, LocalDate dueOn, String timeZone) {
    ZoneId zone = OccurrenceTime.zone(timeZone);
    if (dueOn.isBefore(firstVisibleDay(item, zone)) || !PlannedSchedule.occursOn(item, dueOn)) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Este planejado não tem ocorrência nesta data.");
    }
    if (occurrenceRepository.findByPlannedItem_IdAndDueOn(item.getId(), dueOn).isPresent()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Esta ocorrência já foi lançada ou pulada.");
    }
  }

  /**
   * Primeira data com ocorrências: a de início, quando o planejado inclui o passado; senão, o dia
   * do cadastro no fuso de quem consulta, ou o início, se for depois (ADR 0026).
   */
  private static LocalDate firstVisibleDay(PlannedItemEntity item, ZoneId zone) {
    if (item.getIncludePast()) {
      return item.getStartsOn();
    }
    LocalDate created = LocalDate.ofInstant(item.getCreatedAt(), zone);
    return item.getStartsOn().isAfter(created) ? item.getStartsOn() : created;
  }

  private void apply(UserEntity owner, PlannedItemEntity item, SavePlannedItemRequest request) {
    AccountEntity account = accountRepository.findOwnedByIdForUpdate(request.accountId(), owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Local não encontrado."));
    LoanService.requireNotReceivable(account);
    AccountService.requireInNetWorth(account);
    CategoryEntity category = categoryRepository.findVisibleById(request.categoryId(), owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada."));
    if (category.getAppliesTo() != request.type()) {
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          request.type() == TransactionType.ENTRADA ? "Escolha uma categoria de receita." : "Escolha uma categoria de despesa."
      );
    }
    if (request.startsOn().getYear() < 1970) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data deve ser a partir de 1970.");
    }
    if (request.endsOn() != null) {
      if (request.frequency() == PlannedFrequency.ONCE) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Um planejado de uma vez não tem data de fim.");
      }
      if (request.endsOn().isBefore(request.startsOn())) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data de fim não pode ser antes do início.");
      }
    }
    int installments = Installments.countOf(request.installments(), request.type(), account, request.amountCents());
    if (installments > 1 && request.frequency() != PlannedFrequency.ONCE) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Só um planejado de uma vez pode ser parcelado.");
    }
    item.setKind(request.type());
    item.setDescription(TextNormalizer.normalize(request.description()));
    item.setAmount(request.amountCents());
    item.setAccount(account);
    item.setCategory(category);
    item.setFrequency(request.frequency());
    item.setStartsOn(request.startsOn());
    item.setEndsOn(request.endsOn());
    item.setInstallments(installments);
    item.setIncludePast(request.includePast() == null || request.includePast());
    item.setUpdatedAt(Instant.now());
  }

  private PlannedItemEntity findOwned(UserEntity owner, UUID id) {
    return plannedItemRepository.findOwned(id, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Planejado não encontrado."));
  }

  private static PlannedOccurrenceEntity newOccurrence(PlannedItemEntity item, LocalDate dueOn, OccurrenceStatus status) {
    PlannedOccurrenceEntity occurrence = new PlannedOccurrenceEntity();
    occurrence.setPlannedItem(item);
    occurrence.setDueOn(dueOn);
    occurrence.setStatus(status);
    occurrence.setCreatedAt(Instant.now());
    return occurrence;
  }

  private static PlannedOccurrenceResponse toOccurrence(
      PlannedItemEntity item, LocalDate dueOn, PlannedOccurrenceEntity record, LocalDate today
  ) {
    if (record == null) {
      return toOccurrence(item, dueOn, OccurrenceStatus.PENDING, dueOn.isBefore(today), null, null);
    }
    boolean realized = record.getStatus() == OccurrenceStatus.REALIZED;
    return toOccurrence(
        item,
        dueOn,
        record.getStatus(),
        false,
        realized ? record.getMovement().getId() : null,
        realized ? record.getMovement().getAmount() : null
    );
  }

  private static PlannedOccurrenceResponse toOccurrence(
      PlannedItemEntity item, LocalDate dueOn, OccurrenceStatus status, boolean overdue, UUID movementId, Integer realizedAmount
  ) {
    return new PlannedOccurrenceResponse(
        item.getId(),
        dueOn,
        item.getDescription(),
        item.getKind(),
        item.getAmount(),
        item.getAccount().getId(),
        item.getAccount().getLabel(),
        item.getAccount().getType(),
        item.getCategory().getId(),
        item.getCategory().getLabel(),
        item.getFrequency(),
        item.getInstallments(),
        status,
        overdue,
        movementId,
        realizedAmount
    );
  }

  private static PlannedItemResponse toResponse(PlannedItemEntity item) {
    return new PlannedItemResponse(
        item.getId(),
        item.getDescription(),
        item.getKind(),
        item.getAmount(),
        item.getAccount().getId(),
        item.getAccount().getLabel(),
        item.getAccount().getType(),
        item.getCategory().getId(),
        item.getCategory().getLabel(),
        item.getFrequency(),
        item.getStartsOn(),
        item.getEndsOn(),
        item.getInstallments(),
        item.getIncludePast()
    );
  }
}
