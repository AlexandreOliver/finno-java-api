package api.financas.entity;

import api.financas.enums.OccurrenceStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * O que se fez com uma ocorrência de um planejado (ADR 0026): lançada, com o lançamento criado,
 * ou pulada. Ocorrências sem registro estão pendentes.
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "planned_occurrences")
public class PlannedOccurrenceEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "planned_item_id", nullable = false)
  private PlannedItemEntity plannedItem;

  @Column(name = "due_on", nullable = false)
  private LocalDate dueOn;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private OccurrenceStatus status;

  /** Lançamento criado ao lançar; nulo quando pulada. */
  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "movement_id")
  private MovementEntity movement;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;
}
