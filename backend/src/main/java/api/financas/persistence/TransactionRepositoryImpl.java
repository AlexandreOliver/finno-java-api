package api.financas.persistence;

import api.financas.entity.TransactionEntity;
import api.financas.enums.TransactionType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Repository
public class TransactionRepositoryImpl implements TransactionRepositoryCustom {
  private static final char LIKE_ESCAPE = '\\';

  @PersistenceContext
  private EntityManager entityManager;

  @Override
  public List<TransactionEntity> findPage(TransactionFilter filter, int offset, int limit) {
    var criteriaBuilder = entityManager.getCriteriaBuilder();
    var query = criteriaBuilder.createQuery(TransactionEntity.class);
    var transaction = query.from(TransactionEntity.class);
    transaction.fetch("account");
    transaction.fetch("category");

    query.select(transaction)
        .where(predicates(criteriaBuilder, transaction, filter))
        .orderBy(
            criteriaBuilder.desc(transaction.get("paidAt")),
            criteriaBuilder.desc(transaction.get("id"))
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
    var transaction = query.from(TransactionEntity.class);

    query.multiselect(
            criteriaBuilder.count(transaction),
            criteriaBuilder.sumAsLong(amountOf(criteriaBuilder, transaction, TransactionType.ENTRADA)),
            criteriaBuilder.sumAsLong(amountOf(criteriaBuilder, transaction, TransactionType.SAIDA))
        )
        .where(predicates(criteriaBuilder, transaction, filter));

    var row = entityManager.createQuery(query).getSingleResult();
    return new TransactionTotals(
        orZero(row.get(0, Long.class)),
        orZero(row.get(1, Long.class)),
        orZero(row.get(2, Long.class))
    );
  }

  private static Predicate[] predicates(
      CriteriaBuilder criteriaBuilder,
      Root<TransactionEntity> transaction,
      TransactionFilter filter
  ) {
    List<Predicate> predicates = new ArrayList<>();
    predicates.add(criteriaBuilder.equal(transaction.get("account").get("owner").get("id"), filter.ownerId()));
    predicates.add(criteriaBuilder.greaterThanOrEqualTo(transaction.<LocalDateTime>get("paidAt"), filter.fromAt()));
    predicates.add(criteriaBuilder.lessThan(transaction.<LocalDateTime>get("paidAt"), filter.toExclusive()));
    if (filter.type() != null) {
      predicates.add(criteriaBuilder.equal(transaction.get("type"), filter.type()));
    }
    if (filter.accountId() != null) {
      predicates.add(criteriaBuilder.equal(transaction.get("account").get("id"), filter.accountId()));
    }
    if (filter.categoryId() != null) {
      predicates.add(criteriaBuilder.equal(transaction.get("category").get("id"), filter.categoryId()));
    }
    if (filter.search() != null) {
      predicates.add(criteriaBuilder.like(
          criteriaBuilder.lower(transaction.get("description")),
          "%" + escapeLike(filter.search().toLowerCase(Locale.ROOT)) + "%",
          LIKE_ESCAPE
      ));
    }
    return predicates.toArray(Predicate[]::new);
  }

  /** O valor da movimentação quando ela é do tipo informado; zero quando não é. */
  private static Expression<Integer> amountOf(
      CriteriaBuilder criteriaBuilder,
      Root<TransactionEntity> transaction,
      TransactionType type
  ) {
    return criteriaBuilder.<Integer>selectCase()
        .when(criteriaBuilder.equal(transaction.get("type"), type), transaction.<Integer>get("amount"))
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
