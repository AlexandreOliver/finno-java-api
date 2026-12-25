package api.financas.entity;

import api.financas.enums.GoalPeriod;
import api.financas.enums.TransactionType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Meta de gasto (teto) ou de receita (mínimo), por mês ou por ano, de uma categoria ou do total
 * (ADR 0027), com vigência: vale de {@code startsOn} até {@code endsOn}. O progresso não é guardado:
 * sai do livro-razão e dos planejados.
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "goals")
public class GoalEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "owner_id", nullable = false)
  private UserEntity owner;

  /** {@code SAIDA}: meta de gasto, um teto; {@code ENTRADA}: meta de receita, um mínimo. */
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private TransactionType kind;

  /** Categoria da meta; nula quando a meta é do total. */
  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "category_id")
  private CategoryEntity category;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private GoalPeriod period;

  /** Valor da meta, positivo, em centavos. */
  @Column(nullable = false)
  private Integer amount;

  /** Primeiro dia do primeiro mês (ou ano) em que a meta vale. */
  @Column(name = "starts_on", nullable = false)
  private LocalDate startsOn;

  /** Primeiro dia do último mês (ou ano) em que vale; nulo quando não tem fim. */
  @Column(name = "ends_on")
  private LocalDate endsOn;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;
}
