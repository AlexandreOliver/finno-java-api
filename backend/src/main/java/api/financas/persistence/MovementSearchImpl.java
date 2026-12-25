package api.financas.persistence;

import api.financas.entity.LedgerEntryEntity;
import api.financas.entity.MovementEntity;
import api.financas.enums.MovementKind;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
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
   * Pagina pelos cabeçalhos, que são um por movimentação, e depois carrega as linhas só da página.
   * Buscar as linhas junto com a paginação faria o Hibernate paginar em memória.
   */
  @Override
  public List<MovementEntity> findPage(MovementFilter filter, int offset, int limit) {
    var criteriaBuilder = entityManager.getCriteriaBuilder();
    CriteriaQuery<UUID> query = criteriaBuilder.createQuery(UUID.class);
    var movement = query.from(MovementEntity.class);
    query.select(movement.get("id"))
        .where(predicates(criteriaBuilder, query, movement, filter))
        .orderBy(
            criteriaBuilder.desc(movement.get("occurredAt")),
            criteriaBuilder.desc(movement.get("id"))
        );
    List<UUID> ids = entityManager.createQuery(query)
        .setFirstResult(offset)
        .setMaxResults(limit)
        .getResultList();
    if (ids.isEmpty()) {
      return List.of();
    }

    Map<UUID, MovementEntity> loaded = entityManager.createQuery("""
            select movement from MovementEntity movement
            left join fetch movement.category
            join fetch movement.entries entry
            join fetch entry.account
            where movement.id in :ids
            """, MovementEntity.class)
        .setParameter("ids", ids)
        .getResultList()
        .stream()
        .collect(Collectors.toMap(MovementEntity::getId, Function.identity(), (first, second) -> first));
    return ids.stream().map(loaded::get).toList();
  }

  @Override
  public MovementTotals summarize(MovementFilter filter) {
    var criteriaBuilder = entityManager.getCriteriaBuilder();
    var query = criteriaBuilder.createTupleQuery();
    var movement = query.from(MovementEntity.class);

    query.multiselect(
            criteriaBuilder.count(movement),
            criteriaBuilder.sumAsLong(amountOf(criteriaBuilder, movement, MovementKind.ENTRADA)),
            criteriaBuilder.sumAsLong(amountOf(criteriaBuilder, movement, MovementKind.SAIDA)),
            criteriaBuilder.sumAsLong(amountOf(criteriaBuilder, movement, MovementKind.TRANSFERENCIA))
        )
        .where(predicates(criteriaBuilder, query, movement, filter));

    var row = entityManager.createQuery(query).getSingleResult();
    return new MovementTotals(
        orZero(row.get(0, Long.class)),
        orZero(row.get(1, Long.class)),
        orZero(row.get(2, Long.class)),
        orZero(row.get(3, Long.class))
    );
  }

  private static Predicate[] predicates(
      CriteriaBuilder criteriaBuilder,
      CriteriaQuery<?> query,
      Root<MovementEntity> movement,
      MovementFilter filter
  ) {
    List<Predicate> predicates = new ArrayList<>();
    predicates.add(criteriaBuilder.equal(movement.get("owner").get("id"), filter.ownerId()));
    predicates.add(criteriaBuilder.greaterThanOrEqualTo(movement.<LocalDateTime>get("occurredAt"), filter.fromAt()));
    predicates.add(criteriaBuilder.lessThan(movement.<LocalDateTime>get("occurredAt"), filter.toExclusive()));
    if (filter.kind() != null) {
      predicates.add(criteriaBuilder.equal(movement.get("kind"), filter.kind()));
    }
    if (filter.accountId() != null) {
      Subquery<UUID> inAccount = query.subquery(UUID.class);
      var entry = inAccount.from(LedgerEntryEntity.class);
      inAccount.select(entry.get("id")).where(
          criteriaBuilder.equal(entry.get("movement"), movement),
          criteriaBuilder.equal(entry.get("account").get("id"), filter.accountId())
      );
      predicates.add(criteriaBuilder.exists(inAccount));
    }
    if (filter.categoryId() != null) {
      predicates.add(criteriaBuilder.equal(movement.get("category").get("id"), filter.categoryId()));
    }
    if (filter.search() != null) {
      String pattern = "%" + escapeLike(filter.search().toLowerCase(Locale.ROOT)) + "%";
      Subquery<UUID> accountNamed = query.subquery(UUID.class);
      var entry = accountNamed.from(LedgerEntryEntity.class);
      accountNamed.select(entry.get("id")).where(
          criteriaBuilder.equal(entry.get("movement"), movement),
          criteriaBuilder.like(criteriaBuilder.lower(entry.get("account").get("label")), pattern, LIKE_ESCAPE)
      );
      predicates.add(criteriaBuilder.or(
          criteriaBuilder.like(criteriaBuilder.lower(movement.get("description")), pattern, LIKE_ESCAPE),
          criteriaBuilder.and(
              criteriaBuilder.equal(movement.get("kind"), MovementKind.TRANSFERENCIA),
              criteriaBuilder.exists(accountNamed)
          )
      ));
    }
    return predicates.toArray(Predicate[]::new);
  }

  private static Expression<Integer> amountOf(
      CriteriaBuilder criteriaBuilder,
      Root<MovementEntity> movement,
      MovementKind kind
  ) {
    return criteriaBuilder.<Integer>selectCase()
        .when(criteriaBuilder.equal(movement.get("kind"), kind), movement.<Integer>get("amount"))
        .otherwise(0);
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
