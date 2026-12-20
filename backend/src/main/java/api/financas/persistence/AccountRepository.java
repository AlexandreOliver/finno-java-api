package api.financas.persistence;

import api.financas.entity.AccountEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface AccountRepository extends JpaRepository<AccountEntity, UUID> {
  List<AccountEntity> findAllByOwner_IdOrderByCreatedAtAsc(UUID ownerId);
}
