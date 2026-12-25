package api.financas.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Linha do livro-razão (ADR 0020): quanto uma movimentação mudou o saldo de uma conta.
 * Positivo entra na conta, negativo sai.
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "ledger_entries")
public class LedgerEntryEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "movement_id", nullable = false)
  private MovementEntity movement;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "account_id", nullable = false)
  private AccountEntity account;

  /** Variação do saldo da conta, em centavos; nunca zero. */
  @Column(nullable = false)
  private Integer amount;

  /** Cópia da data local do cabeçalho, para somar por conta e período. */
  @Column(name = "occurred_at", nullable = false)
  private LocalDateTime occurredAt;
}
