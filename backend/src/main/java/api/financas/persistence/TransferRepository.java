package api.financas.persistence;

import api.financas.entity.TransferEntity;
import api.financas.persistence.summary.SummaryProjections.AccountTotal;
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
      select count(transfer) > 0 from TransferEntity transfer
      where transfer.sourceAccount.id = :accountId or transfer.targetAccount.id = :accountId
      """)
  boolean existsForAccount(@Param("accountId") UUID accountId);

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

  /** Quanto entrou em cada conta por transferências no período. */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$AccountTotal(
          transfer.targetAccount.id, sum(transfer.amount))
      from TransferEntity transfer
      where transfer.targetAccount.owner.id = :ownerId
        and transfer.executedAt >= :fromAt
        and transfer.executedAt < :toExclusive
      group by transfer.targetAccount.id
      """)
  List<AccountTotal> sumIncomingByAccount(
      @Param("ownerId") UUID ownerId,
      @Param("fromAt") LocalDateTime fromAt,
      @Param("toExclusive") LocalDateTime toExclusive
  );

  /** Quanto saiu de cada conta por transferências no período. */
  @Query("""
      select new api.financas.persistence.summary.SummaryProjections$AccountTotal(
          transfer.sourceAccount.id, sum(transfer.amount))
      from TransferEntity transfer
      where transfer.sourceAccount.owner.id = :ownerId
        and transfer.executedAt >= :fromAt
        and transfer.executedAt < :toExclusive
      group by transfer.sourceAccount.id
      """)
  List<AccountTotal> sumOutgoingByAccount(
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
