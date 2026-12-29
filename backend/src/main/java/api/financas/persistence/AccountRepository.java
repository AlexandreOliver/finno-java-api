package api.financas.persistence;

import api.financas.entity.AccountEntity;
import api.financas.enums.AccountType;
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

  /** Só o id: carregar a conta antes de travá-la deixaria um saldo antigo na sessão. */
  @Query("select account.id from AccountEntity account where account.owner.id = :ownerId and account.type = :type")
  List<UUID> findIdsByType(@Param("ownerId") UUID ownerId, @Param("type") AccountType type);

  /**
   * Verifica o nome junto com a instituição, sem diferenciar maiúsculas (ADR 0009).
   * Passe {@code ""} como instituição para contas sem instituição.
   */
  @Query("""
      select count(account) > 0 from AccountEntity account
      where account.owner.id = :ownerId
        and lower(account.label) = lower(:label)
        and lower(coalesce(account.institutionName, '')) = lower(:institutionName)
      """)
  boolean existsWithLabelAndInstitution(
      @Param("ownerId") UUID ownerId,
      @Param("label") String label,
      @Param("institutionName") String institutionName
  );

  /** Como {@link #existsWithLabelAndInstitution}, ignorando a própria conta, para a edição. */
  @Query("""
      select count(account) > 0 from AccountEntity account
      where account.owner.id = :ownerId
        and account.id <> :accountId
        and lower(account.label) = lower(:label)
        and lower(coalesce(account.institutionName, '')) = lower(:institutionName)
      """)
  boolean existsWithLabelAndInstitutionExcept(
      @Param("ownerId") UUID ownerId,
      @Param("accountId") UUID accountId,
      @Param("label") String label,
      @Param("institutionName") String institutionName
  );

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select account from AccountEntity account where account.id = :accountId and account.owner.id = :ownerId")
  Optional<AccountEntity> findOwnedByIdForUpdate(
      @Param("accountId") UUID accountId,
      @Param("ownerId") UUID ownerId
  );
}
