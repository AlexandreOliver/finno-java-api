package api.financas.entity;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

/**
 * Movimentação de dinheiro entre dois locais do mesmo usuário (ADR 0007).
 * Não é receita nem despesa: altera apenas a distribuição do saldo total.
 */
@Data
@NoArgsConstructor
@Entity
@Table(name = "transfers")
public class TransferEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "source_account_id", nullable = false)
  private AccountEntity sourceAccount;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "target_account_id", nullable = false)
  private AccountEntity targetAccount;

  @Column(name = "amount", nullable = false)
  private Integer amount;

  @Column(name = "description", length = 200)
  private String description;

  @Column(name = "executed_at", nullable = false)
  private Instant executedAt;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;
}
