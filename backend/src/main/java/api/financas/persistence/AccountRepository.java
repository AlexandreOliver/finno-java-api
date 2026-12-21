package api.financas.persistence;

import api.financas.entity.AccountEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AccountRepository extends JpaRepository<AccountEntity, UUID> {
  List<AccountEntity> findAllByOwner_IdOrderByCreatedAtAsc(UUID ownerId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select account from AccountEntity account where account.id = :accountId and account.owner.id = :ownerId")
  Optional<AccountEntity> findOwnedByIdForUpdate(
      @Param("accountId") UUID accountId,
      @Param("ownerId") UUID ownerId
  );
}
