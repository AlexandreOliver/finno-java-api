package api.financas.persistence;

import api.financas.entity.TransactionEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface TransactionRepository extends JpaRepository<TransactionEntity, UUID>, TransactionRepositoryCustom {
  boolean existsByCategory_Id(UUID categoryId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("""
      select transaction from TransactionEntity transaction
      where transaction.id = :transactionId and transaction.account.owner.id = :ownerId
      """)
  Optional<TransactionEntity> findOwnedByIdForUpdate(
      @Param("transactionId") UUID transactionId,
      @Param("ownerId") UUID ownerId
  );
}
