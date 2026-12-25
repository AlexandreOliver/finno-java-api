package api.financas.entity;

import api.financas.enums.CriterionKind;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/**
 * Critério da análise financeira (ADR 0028): um tipo pronto com parâmetros, obrigatório ou
 * desejável. O resultado da avaliação não é guardado.
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "criteria")
public class CriterionEntity {
  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "owner_id", nullable = false)
  private UserEntity owner;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 30)
  private CriterionKind kind;

  @Column(nullable = false)
  private Boolean required;

  @Column(name = "amount_cents")
  private Long amountCents;

  private Integer percent;

  private Integer months;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "account_id")
  private AccountEntity account;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;
}
