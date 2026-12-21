package api.financas.persistence;

import api.financas.entity.TransactionEntity;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public interface TransactionRepositoryCustom {
  List<TransactionEntity> findAllForOwnerAndPeriod(UUID ownerId, LocalDateTime fromAt, LocalDateTime toExclusive);
}
