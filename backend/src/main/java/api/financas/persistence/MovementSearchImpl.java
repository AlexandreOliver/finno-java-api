package api.financas.persistence;

import api.financas.entity.LedgerEntryEntity;
import api.financas.entity.MovementEntity;
import api.financas.enums.MovementKind;
import api.financas.enums.WealthTreatment;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

public class MovementSearchImpl implements MovementSearch {
  private static final char LIKE_ESCAPE = '\\';

  @PersistenceContext
  private EntityManager entityManager;

  /**
   * Pagina pelas linhas que representam cada item (ADR 0025): uma por parcela de receita ou despesa
   * e, numa transferência, só a de origem. Depois carrega só os cabeçalhos da página, com todas as
   * linhas. Buscar as linhas junto com a paginação faria o Hibernate paginar em memória.
   */
  @Override
  public List<LedgerEntryEntity> findPage(MovementFilter filter, int offset, int limit) {
    var criteriaBuilder = entityManager.getCriteriaBuilder();
    CriteriaQuery<UUID> query = criteriaBuilder.createQuery(UUID.class);
    Root<LedgerEntryEntity> entry = query.from(LedgerEntryEntity.class);
    Join<LedgerEntryEntity, MovementEntity> movement = entry.join("movement");
    query.select(entry.get("id"))
        .where(predicates(criteriaBuilder, query, entry, movement, filter))
        .orderBy(
            criteriaBuilder.desc(entry.get("occurredAt")),
            criteriaBuilder.desc(movement.get("id")),
            criteriaBuilder.desc(entry.get("id"))
        );
    List<UUID> ids = entityManager.createQuery(query)
        .setFirstResult(offset)
        .setMaxResults(limit)
        .getResultList();
    if (ids.isEmpty()) {
      return List.of();
    }

    List<UUID> movementIds = entityManager.createQuery(
            "select entry.movement.id from LedgerEntryEntity entry where entry.id in :ids", UUID.class)
        .setParameter("ids", ids)
        .getResultList();
    Map<UUID, LedgerEntryEntity> loaded = entityManager.createQuery("""
            select distinct movement from MovementEntity movement
            left join fetch movement.category
            join fetch movement.entries entry
            join fetch entry.account
            where movement.id in :ids
            """, MovementEntity.class)
        .setParameter("ids", movementIds)
        .getResultList()
        .stream()
        .flatMap(item -> item.getEntries().stream())
        .collect(Collectors.toMap(LedgerEntryEntity::getId, Function.identity(), (first, second) -> first));
    return ids.stream().map(loaded::get).toList();
  }

  @Override
  public MovementTotals summarize(MovementFilter filter) {
    var criteriaBuilder = entityManager.getCriteriaBuilder();
    var query = criteriaBuilder.createTupleQuery();
    Root<LedgerEntryEntity> entry = query.from(LedgerEntryEntity.class);
    Join<LedgerEntryEntity, MovementEntity> movement = entry.join("movement");

    query.multiselect(
            criteriaBuilder.count(entry),
            criteriaBuilder.sumAsLong(amountWhen(criteriaBuilder, entry,
                criteriaBuilder.and(criteriaBuilder.equal(movement.get("kind"), MovementKind.ENTRADA), inNetWorth(criteriaBuilder, entry)))),
            criteriaBuilder.sumAsLong(amountWhen(criteriaBuilder, entry, criteriaBuilder.or(
                criteriaBuilder.and(criteriaBuilder.equal(movement.get("kind"), MovementKind.SAIDA), inNetWorth(criteriaBuilder, entry)),
                isTopUp(criteriaBuilder, movement)))),
            criteriaBuilder.sumAsLong(amountWhen(criteriaBuilder, entry, criteriaBuilder.and(
                criteriaBuilder.equal(movement.get("kind"), MovementKind.TRANSFERENCIA),
                criteriaBuilder.isNull(movement.get("category"))))),
            criteriaBuilder.sumAsLong(amountWhen(criteriaBuilder, entry,
                criteriaBuilder.equal(movement.get("kind"), MovementKind.REEMBOLSO)))
        )
        .where(predicates(criteriaBuilder, query, entry, movement, filter));

    var row = entityManager.createQuery(query).getSingleResult();
    return new MovementTotals(
        orZero(row.get(0, Long.class)),
        orZero(row.get(1, Long.class)),
        orZero(row.get(2, Long.class)),
        orZero(row.get(3, Long.class)),
        orZero(row.get(4, Long.class))
    );
  }

  private static Predicate[] predicates(
      CriteriaBuilder criteriaBuilder,
      CriteriaQuery<?> query,
      Root<LedgerEntryEntity> entry,
      Join<LedgerEntryEntity, MovementEntity> movement,
      MovementFilter filter
  ) {
    List<Predicate> predicates = new ArrayList<>();
    predicates.add(criteriaBuilder.equal(movement.get("owner").get("id"), filter.ownerId()));
    // Um item por parcela; a transferência aparece uma vez, pela linha de origem.
    predicates.add(criteriaBuilder.or(
        criteriaBuilder.notEqual(movement.get("kind"), MovementKind.TRANSFERENCIA),
        criteriaBuilder.lessThan(entry.<Integer>get("amount"), 0)
    ));
    predicates.add(criteriaBuilder.greaterThanOrEqualTo(entry.<LocalDateTime>get("occurredAt"), filter.fromAt()));
    predicates.add(criteriaBuilder.lessThan(entry.<LocalDateTime>get("occurredAt"), filter.toExclusive()));
    if (filter.kind() != null) {
      Predicate sameKind = criteriaBuilder.equal(movement.get("kind"), filter.kind());
      // Uma recarga é transferência e também despesa: aparece nos dois filtros (ADR 0043).
      predicates.add(filter.kind() == MovementKind.SAIDA
          ? criteriaBuilder.or(sameKind, isTopUp(criteriaBuilder, movement))
          : sameKind);
    }
    if (filter.accountIds() != null && !filter.accountIds().isEmpty()) {
      // Numa transferência, vale a origem ou o destino; nos outros tipos, a conta da própria linha.
      Subquery<UUID> inAccount = query.subquery(UUID.class);
      var other = inAccount.from(LedgerEntryEntity.class);
      inAccount.select(other.get("id")).where(
          criteriaBuilder.equal(other.get("movement"), movement),
          other.get("account").get("id").in(filter.accountIds())
      );
      predicates.add(criteriaBuilder.or(
          entry.get("account").get("id").in(filter.accountIds()),
          criteriaBuilder.and(
              criteriaBuilder.equal(movement.get("kind"), MovementKind.TRANSFERENCIA),
              criteriaBuilder.exists(inAccount)
          )
      ));
    }
    if (filter.categoryId() != null) {
      predicates.add(criteriaBuilder.equal(movement.get("category").get("id"), filter.categoryId()));
    }
    if (filter.awaitingRefund()) {
      Subquery<Integer> refunded = query.subquery(Integer.class);
      var other = refunded.from(LedgerEntryEntity.class);
      refunded.select(criteriaBuilder.sum(other.<Integer>get("refunded")))
          .where(criteriaBuilder.equal(other.get("movement"), movement));
      predicates.add(criteriaBuilder.greaterThan(movement.<Integer>get("refundExpected"), refunded));
    }
    if (filter.search() != null) {
      String pattern = "%" + escapeLike(filter.search().toLowerCase(Locale.ROOT)) + "%";
      Subquery<UUID> accountNamed = query.subquery(UUID.class);
      var other = accountNamed.from(LedgerEntryEntity.class);
      accountNamed.select(other.get("id")).where(
          criteriaBuilder.equal(other.get("movement"), movement),
          criteriaBuilder.like(criteriaBuilder.lower(other.get("account").get("label")), pattern, LIKE_ESCAPE)
      );
      predicates.add(criteriaBuilder.or(
          criteriaBuilder.like(criteriaBuilder.lower(movement.get("description")), pattern, LIKE_ESCAPE),
          criteriaBuilder.like(criteriaBuilder.lower(movement.get("counterparty")), pattern, LIKE_ESCAPE),
          criteriaBuilder.and(
              criteriaBuilder.equal(movement.get("kind"), MovementKind.TRANSFERENCIA),
              criteriaBuilder.exists(accountNamed)
          )
      ));
    }
    return predicates.toArray(Predicate[]::new);
  }

  /** O valor da linha, sem sinal e sem o que foi reembolsado (ADR 0042), quando a condição vale; zero quando não vale. */
  private static Expression<Integer> amountWhen(
      CriteriaBuilder criteriaBuilder,
      Root<LedgerEntryEntity> entry,
      Predicate condition
  ) {
    return criteriaBuilder.<Integer>selectCase()
        .when(condition, criteriaBuilder.diff(
            criteriaBuilder.abs(entry.<Integer>get("amount")), entry.<Integer>get("refunded")))
        .otherwise(0);
  }

  /** O que se lança numa conta fora do patrimônio só muda o saldo dela (ADR 0043). */
  private static Predicate inNetWorth(CriteriaBuilder criteriaBuilder, Root<LedgerEntryEntity> entry) {
    return criteriaBuilder.notEqual(entry.get("account").get("wealthTreatment"), WealthTreatment.OUTSIDE);
  }

  /** Uma transferência com categoria, que é despesa (ADR 0043). */
  private static Predicate isTopUp(CriteriaBuilder criteriaBuilder, Join<LedgerEntryEntity, MovementEntity> movement) {
    return criteriaBuilder.and(
        criteriaBuilder.equal(movement.get("kind"), MovementKind.TRANSFERENCIA),
        criteriaBuilder.isNotNull(movement.get("category")));
  }

  /** Faz {@code %} e {@code _} digitados pelo usuário valerem como texto, não como curinga. */
  private static String escapeLike(String text) {
    return text
        .replace(String.valueOf(LIKE_ESCAPE), "" + LIKE_ESCAPE + LIKE_ESCAPE)
        .replace("%", LIKE_ESCAPE + "%")
        .replace("_", LIKE_ESCAPE + "_");
  }

  private static long orZero(Long value) {
    return value == null ? 0 : value;
  }
}
