package api.financas.entity;

import api.financas.enums.AccountType;
import api.financas.enums.MoneyBucket;
import api.financas.enums.WealthTreatment;
import jakarta.persistence.*;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.Setter;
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

  /** Se conta no disponível, só no patrimônio ou em nenhum dos dois (ADR 0043). */
  @Enumerated(EnumType.STRING)
  @Column(name = "wealth_treatment", nullable = false, length = 20)
  private WealthTreatment wealthTreatment = WealthTreatment.AVAILABLE;

  /**
   * Cópia do tratamento para a versão anterior da API: verdadeiro só num investimento disponível. Quem decide é
   * {@link #wealthTreatment} (ADR 0043).
   */
  @Setter(AccessLevel.NONE)
  @Column(name = "counts_as_available", nullable = false)
  private boolean countsAsAvailable;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  /** Muda o tratamento e a cópia dele que a versão anterior da API lê. */
  public void setWealthTreatment(WealthTreatment wealthTreatment) {
    this.wealthTreatment = wealthTreatment;
    this.countsAsAvailable = type == AccountType.INVESTMENT && wealthTreatment == WealthTreatment.AVAILABLE;
  }

  /** Em qual parte do patrimônio o saldo entra (ADR 0037). */
  public MoneyBucket bucket() {
    if (type == AccountType.RECEIVABLE) {
      return MoneyBucket.RECEIVABLE;
    }
    if (emergencyReserve) {
      return MoneyBucket.RESERVE;
    }
    return switch (wealthTreatment) {
      case AVAILABLE -> MoneyBucket.AVAILABLE;
      case NET_WORTH_ONLY -> MoneyBucket.INVESTED;
      case OUTSIDE -> MoneyBucket.OUTSIDE;
    };
  }

}