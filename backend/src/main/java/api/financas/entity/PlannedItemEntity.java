package api.financas.entity;

import api.financas.enums.PlannedFrequency;
import api.financas.enums.TransactionType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Uma receita ou despesa planejada (ADR 0026): uma expectativa, fora do livro-razão. As
 * ocorrências são calculadas a partir da frequência e das datas.
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "planned_items")
public class PlannedItemEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "owner_id", nullable = false)
  private UserEntity owner;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private TransactionType kind;

  @Column(nullable = false, length = 200)
  private String description;

  /** Valor previsto, positivo, em centavos; numa compra parcelada, o total. */
  @Column(nullable = false)
  private Integer amount;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "account_id", nullable = false)
  private AccountEntity account;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "category_id", nullable = false)
  private CategoryEntity category;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private PlannedFrequency frequency;

  /** Data da única ocorrência, ou da primeira, que também dá o dia (e o mês, se anual). */
  @Column(name = "starts_on", nullable = false)
  private LocalDate startsOn;

  /** Última data possível de uma que se repete; nula quando não tem fim. */
  @Column(name = "ends_on")
  private LocalDate endsOn;

  /** Parcelas de uma compra no cartão; 1 nos demais. */
  @Column(nullable = false)
  private Integer installments;

  /**
   * Se as ocorrências entre a data de início e o dia do cadastro aparecem (lançamento retroativo);
   * falso quando o planejado conta só a partir do cadastro.
   */
  @Column(name = "include_past", nullable = false)
  private Boolean includePast;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;
}
