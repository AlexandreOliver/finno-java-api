package api.financas.persistence;

import api.financas.entity.CriterionEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

/** Critérios da análise financeira (ADR 0028). */
public interface CriterionRepository extends JpaRepository<CriterionEntity, UUID> {

  /** Critérios do usuário, com o cartão do teto da fatura, na ordem em que foram criados. */
  @Query("""
      select criterion from CriterionEntity criterion
      left join fetch criterion.account
      where criterion.owner.id = :ownerId
      order by criterion.createdAt
      """)
  List<CriterionEntity> findAllOwned(@Param("ownerId") UUID ownerId);

  void deleteAllByAccount_Id(UUID accountId);
}
