package api.financas.entity;

import api.financas.enums.AccountType;
import api.financas.enums.MoneyBucket;
import jakarta.persistence.*;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Data
@NoArgsConstructor
@Entity
@Table(name = "accounts")
public class AccountEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(name = "id", nullable = false)
  private UUID id;

  @Size(max = 100)
  @Column(name = "label", nullable = false, length = 100)
  private String label;

  @Enumerated(EnumType.STRING)
  @Column(name = "account_type", nullable = false, length = 20)
  private AccountType type;

  @Size(max = 120)
  @Column(name = "institution_name", length = 120)
  private String institutionName;

  @EqualsAndHashCode.Exclude
  @ToString.Exclude
  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "owner_id",  nullable = false)
  private UserEntity owner;

  @Column(name = "balance", nullable = false)
  private Integer balance;

  /** Saldo na data de abertura, em centavos; não muda depois do cadastro (ADR 0014). */
  @Column(name = "opening_balance", nullable = false)
  private Integer openingBalance;

  /** Data local a partir da qual o saldo inicial existe (ADR 0014). */
  @Column(name = "opened_on", nullable = false)
  private LocalDate openedOn;

  /** Dia do mês em que a fatura do cartão fecha; só em {@code CREDIT_CARD} (ADR 0025). */
  @Column(name = "closing_day")
  private Integer closingDay;

  /** Dia do mês em que a fatura do cartão vence; só em {@code CREDIT_CARD} (ADR 0025). */
  @Column(name = "due_day")
  private Integer dueDay;

  /** Faz parte da reserva de emergência; nunca num cartão (ADR 0030). */
  @Column(name = "emergency_reserve", nullable = false)
  private boolean emergencyReserve;

  /** Conta como saldo disponível; só num investimento que não é reserva (ADR 0037). */
  @Column(name = "counts_as_available", nullable = false)
  private boolean countsAsAvailable;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  /** Em qual parte do patrimônio o saldo entra (ADR 0037). */
  public MoneyBucket bucket() {
    if (type == AccountType.RECEIVABLE) {
      return MoneyBucket.RECEIVABLE;
    }
    if (emergencyReserve) {
      return MoneyBucket.RESERVE;
    }
    return type == AccountType.INVESTMENT && !countsAsAvailable ? MoneyBucket.INVESTED : MoneyBucket.AVAILABLE;
  }

}