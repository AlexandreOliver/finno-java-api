package api.financas.persistence;

import api.financas.entity.TransactionEntity;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.criteria.Predicate;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Repository
public class TransactionRepositoryImpl implements TransactionRepositoryCustom {
  @PersistenceContext
  private EntityManager entityManager;

  @Override
  public List<TransactionEntity> findAllForOwnerAndPeriod(UUID ownerId, LocalDateTime fromAt, LocalDateTime toExclusive) {
    var criteriaBuilder = entityManager.getCriteriaBuilder();
    var query = criteriaBuilder.createQuery(TransactionEntity.class);
    var transaction = query.from(TransactionEntity.class);
    transaction.fetch("account");
    transaction.fetch("category");

    List<Predicate> predicates = new ArrayList<>();
    predicates.add(criteriaBuilder.equal(transaction.get("account").get("owner").get("id"), ownerId));
    if (fromAt != null) {
      predicates.add(criteriaBuilder.greaterThanOrEqualTo(transaction.<LocalDateTime>get("paidAt"), fromAt));
    }
    if (toExclusive != null) {
      predicates.add(criteriaBuilder.lessThan(transaction.<LocalDateTime>get("paidAt"), toExclusive));
    }

    query.select(transaction)
        .where(predicates.toArray(Predicate[]::new))
        .orderBy(
            criteriaBuilder.desc(transaction.get("paidAt")),
            criteriaBuilder.desc(transaction.get("id"))
        );
    return entityManager.createQuery(query).getResultList();
  }
}
