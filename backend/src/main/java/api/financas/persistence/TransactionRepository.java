package api.financas.persistence;

import api.financas.entity.TransactionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface TransactionRepository extends JpaRepository<TransactionEntity, UUID>, TransactionRepositoryCustom {
}
