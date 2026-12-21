package api.financas.persistence;

import api.financas.entity.TransferEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TransferRepository extends JpaRepository<TransferEntity, UUID> {
  @Query("""
      select transfer from TransferEntity transfer
      join fetch transfer.sourceAccount source
      join fetch transfer.targetAccount target
      where source.owner.id = :ownerId
        and transfer.executedAt >= :fromAt
        and transfer.executedAt < :toExclusive
      order by transfer.executedAt desc, transfer.createdAt desc
      """)
  List<TransferEntity> findAllForOwnerAndPeriod(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toExclusive") LocalDateTime toExclusive
  );

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("""
      select transfer from TransferEntity transfer
      where transfer.id = :transferId and transfer.sourceAccount.owner.id = :ownerId
      """)
  Optional<TransferEntity> findOwnedByIdForUpdate(
      @Param("transferId") UUID transferId,
      @Param("ownerId") UUID ownerId
  );
}
