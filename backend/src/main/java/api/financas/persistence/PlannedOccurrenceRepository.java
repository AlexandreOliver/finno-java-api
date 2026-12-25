package api.financas.persistence;

import api.financas.entity.PlannedOccurrenceEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PlannedOccurrenceRepository extends JpaRepository<PlannedOccurrenceEntity, UUID> {

  /** Registros das ocorrências do usuário entre as datas, inclusive, com o lançamento de cada uma. */
  @Query("""
      select occurrence from PlannedOccurrenceEntity occurrence
      left join fetch occurrence.movement
      where occurrence.plannedItem.owner.id = :ownerId
        and occurrence.dueOn between :from and :to
      """)
  List<PlannedOccurrenceEntity> findOwnedBetween(
      @Param("ownerId") UUID ownerId,
      @Param("from") LocalDate from,
      @Param("to") LocalDate to
  );

  Optional<PlannedOccurrenceEntity> findByPlannedItem_IdAndDueOn(UUID plannedItemId, LocalDate dueOn);

  List<PlannedOccurrenceEntity> findAllByPlannedItem_Id(UUID plannedItemId);
}

