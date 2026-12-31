package api.financas.entity;

import api.financas.enums.MovementKind;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Cabeçalho de uma movimentação no livro-razão (ADR 0020): o que aconteceu, quando e com qual
 * valor nominal. O efeito em cada conta fica nas {@link #entries linhas}, com sinal.
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "movements")
public class MovementEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "owner_id", nullable = false)
  private UserEntity owner;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private MovementKind kind;

  /** Obrigatória em receitas e despesas; opcional em transferências. */
  @Column(length = 200)
  private String description;

  /** Categoria de receitas, despesas e recargas; nula nas outras transferências (ADR 0043). */
  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "category_id")
  private CategoryEntity category;

  /** O empréstimo que esta devolução ou baixa abate; nulo nas demais, inclusive no próprio empréstimo (ADR 0041). */
  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "loan_id")
  private MovementEntity loan;

  /** A outra pessoa de um empréstimo, copiada para as devoluções e baixas dele; nula nas demais (ADR 0041). */
  @Column(length = 100)
  private String counterparty;

  /** A compra que este reembolso devolve, no todo ou em parte; nulo nas demais (ADR 0042). */
  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "refund_of_id")
  private MovementEntity refundOf;

  /**
   * Numa compra marcada como aguardando reembolso, o total que deve ter sido reembolsado para a espera acabar;
   * nulo sem a marca (ADR 0042).
   */
  @Column(name = "refund_expected")
  private Integer refundExpected;

  /** Valor nominal, positivo, em centavos. */
  @Column(nullable = false)
  private Integer amount;

  /** Data e hora local em que aconteceu, no fuso {@link #timeZone} (ADR 0011). */
  @Column(name = "occurred_at", nullable = false)
  private LocalDateTime occurredAt;

  /** Fuso IANA de quem registrou, como "America/Sao_Paulo". */
  @Column(name = "time_zone", nullable = false, length = 64)
  private String timeZone;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @OneToMany(mappedBy = "movement", cascade = CascadeType.ALL, orphanRemoval = true)
  /** Pela data, e na mesma data pelo valor: parcelas em ordem, e a origem antes do destino numa transferência. */
  @OrderBy("occurredAt, amount")
  private List<LedgerEntryEntity> entries = new ArrayList<>();

  /** Acrescenta uma linha na conta, com a data local deste cabeçalho. */
  public LedgerEntryEntity addEntry(AccountEntity account, int signedAmount) {
    return addEntry(account, signedAmount, occurredAt);
  }

  /** Acrescenta uma linha com data própria, como a parcela de um mês seguinte (ADR 0025). */
  public LedgerEntryEntity addEntry(AccountEntity account, int signedAmount, LocalDateTime entryOccurredAt) {
    LedgerEntryEntity entry = new LedgerEntryEntity();
    entry.setMovement(this);
    entry.setAccount(account);
    entry.setAmount(signedAmount);
    entry.setOccurredAt(entryOccurredAt);
    entries.add(entry);
    return entry;
  }

  /**
   * Muda a data local do cabeçalho. Quem tem uma linha só (transferências têm duas, na mesma data)
   * acompanha a nova data; parcelas são refeitas por quem edita a compra.
   */
  public void setOccurredAt(LocalDateTime occurredAt) {
    this.occurredAt = occurredAt;
    if (kind == MovementKind.TRANSFERENCIA || entries.size() <= 1) {
      entries.forEach(entry -> entry.setOccurredAt(occurredAt));
    }
  }

  /** A linha da primeira parcela: numa receita ou despesa, todas as linhas são da mesma conta. */
  public LedgerEntryEntity firstEntry() {
    if (entries.isEmpty()) {
      throw new IllegalStateException("A movimentação " + id + " não tem linhas.");
    }
    return entries.getFirst();
  }

  /** Quanto desta compra já foi reembolsado (ADR 0042). */
  public int refundedAmount() {
    return entries.stream().mapToInt(LedgerEntryEntity::getRefunded).sum();
  }

  /** Quanto ainda se espera de reembolso; zero quando a compra não aguarda nenhum. */
  public int awaitedRefund() {
    return refundExpected == null ? 0 : Math.max(0, refundExpected - refundedAmount());
  }

  /** Número de parcelas de uma receita ou despesa: uma linha por parcela (ADR 0025). */
  public int installmentCount() {
    return kind == MovementKind.TRANSFERENCIA ? 1 : entries.size();
  }
}
