package api.financas.entity;

import api.financas.enums.GoalPeriod;
import api.financas.enums.GoalKind;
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

  /**
   * {@code SAIDA}: meta de gasto, um teto; {@code ENTRADA}: meta de receita, um mínimo;
   * {@code SAVINGS}: poupança do mês; {@code EMERGENCY_RESERVE}: reserva de emergência (ADR 0030).
   */
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 30)
  private GoalKind kind;

  /** Categoria da meta; nula quando a meta é do total. Na poupança, a categoria de receita da base. */
  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "category_id")
  private CategoryEntity category;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private GoalPeriod period;

  /** Valor da meta, positivo, em centavos; nulo na poupança em percentual e na reserva em meses. */
  private Integer amount;

  /** Poupança: percentual das receitas, de 1 a 100. */
  private Integer percent;

  /** Reserva: quantos meses do gasto médio, de 1 a 24. */
  private Integer months;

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
