package api.financas.persistence;

import api.financas.entity.LedgerEntryEntity;
import api.financas.entity.MovementEntity;
import api.financas.enums.MovementKind;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class TransactionSearchImpl implements TransactionSearch {
  private static final char LIKE_ESCAPE = '\\';

  @PersistenceContext
  private EntityManager entityManager;

  @Override
  @SuppressWarnings("unchecked")
  public List<LedgerEntryEntity> findPage(TransactionFilter filter, int offset, int limit) {
    var criteriaBuilder = entityManager.getCriteriaBuilder();
    var query = criteriaBuilder.createQuery(LedgerEntryEntity.class);
    var entry = query.from(LedgerEntryEntity.class);
    entry.fetch("account");
    var movement = (Join<LedgerEntryEntity, MovementEntity>) entry.<LedgerEntryEntity, MovementEntity>fetch("movement");
    movement.fetch("category");

    query.select(entry)
        .where(predicates(criteriaBuilder, entry, movement, filter))
        .orderBy(
            criteriaBuilder.desc(movement.get("occurredAt")),
            criteriaBuilder.desc(movement.get("id"))
        );
    return entityManager.createQuery(query)
        .setFirstResult(offset)
        .setMaxResults(limit)
        .getResultList();
  }

  @Override
  public TransactionTotals summarize(TransactionFilter filter) {
    var criteriaBuilder = entityManager.getCriteriaBuilder();
    var query = criteriaBuilder.createTupleQuery();
    var entry = query.from(LedgerEntryEntity.class);
    var movement = entry.<LedgerEntryEntity, MovementEntity>join("movement");

    query.multiselect(
            criteriaBuilder.count(entry),
            criteriaBuilder.sumAsLong(amountOf(criteriaBuilder, movement, MovementKind.ENTRADA)),
            criteriaBuilder.sumAsLong(amountOf(criteriaBuilder, movement, MovementKind.SAIDA))
        )
        .where(predicates(criteriaBuilder, entry, movement, filter));

    var row = entityManager.createQuery(query).getSingleResult();
    return new TransactionTotals(
        orZero(row.get(0, Long.class)),
        orZero(row.get(1, Long.class)),
        orZero(row.get(2, Long.class))
    );
  }

  private static Predicate[] predicates(
      CriteriaBuilder criteriaBuilder,
      Root<LedgerEntryEntity> entry,
      Join<LedgerEntryEntity, MovementEntity> movement,
      TransactionFilter filter
  ) {
    List<Predicate> predicates = new ArrayList<>();
    predicates.add(criteriaBuilder.equal(movement.get("owner").get("id"), filter.ownerId()));
    if (filter.type() != null) {
      predicates.add(criteriaBuilder.equal(movement.get("kind"), MovementKind.of(filter.type())));
    } else {
      predicates.add(movement.get("kind").in(MovementKind.ENTRADA, MovementKind.SAIDA));
    }
    predicates.add(criteriaBuilder.greaterThanOrEqualTo(movement.<LocalDateTime>get("occurredAt"), filter.fromAt()));
    predicates.add(criteriaBuilder.lessThan(movement.<LocalDateTime>get("occurredAt"), filter.toExclusive()));
    if (filter.accountId() != null) {
      predicates.add(criteriaBuilder.equal(entry.get("account").get("id"), filter.accountId()));
    }
    if (filter.categoryId() != null) {
      predicates.add(criteriaBuilder.equal(movement.get("category").get("id"), filter.categoryId()));
    }
    if (filter.search() != null) {
      predicates.add(criteriaBuilder.like(
          criteriaBuilder.lower(movement.get("description")),
          "%" + escapeLike(filter.search().toLowerCase(Locale.ROOT)) + "%",
          LIKE_ESCAPE
      ));
    }
    return predicates.toArray(Predicate[]::new);
  }

  /** O valor da movimentação quando ela é do tipo informado; zero quando não é. */
  private static Expression<Integer> amountOf(
      CriteriaBuilder criteriaBuilder,
      Join<LedgerEntryEntity, MovementEntity> movement,
      MovementKind kind
  ) {
    return criteriaBuilder.<Integer>selectCase()
        .when(criteriaBuilder.equal(movement.get("kind"), kind), movement.<Integer>get("amount"))
        .otherwise(0);
  }

  /** Faz {@code %} e {@code _} digitados pelo usuário valerem como texto, não como curinga. */
  static String escapeLike(String text) {
    return text
        .replace(String.valueOf(LIKE_ESCAPE), "" + LIKE_ESCAPE + LIKE_ESCAPE)
        .replace("%", LIKE_ESCAPE + "%")
        .replace("_", LIKE_ESCAPE + "_");
  }

  private static long orZero(Long value) {
    return value == null ? 0 : value;
  }
}
