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

  /** Categoria de receitas e despesas; nula em transferências. */
  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "category_id")
  private CategoryEntity category;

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
  @OrderBy("amount")
  private List<LedgerEntryEntity> entries = new ArrayList<>();

  /** Acrescenta uma linha na conta, com a data local deste cabeçalho. */
  public LedgerEntryEntity addEntry(AccountEntity account, int signedAmount) {
    LedgerEntryEntity entry = new LedgerEntryEntity();
    entry.setMovement(this);
    entry.setAccount(account);
    entry.setAmount(signedAmount);
    entry.setOccurredAt(occurredAt);
    entries.add(entry);
    return entry;
  }

  /** Muda a data local do cabeçalho e das linhas juntas. */
  public void setOccurredAt(LocalDateTime occurredAt) {
    this.occurredAt = occurredAt;
    entries.forEach(entry -> entry.setOccurredAt(occurredAt));
  }

  /** A única linha de uma receita ou despesa. */
  public LedgerEntryEntity singleEntry() {
    if (entries.size() != 1) {
      throw new IllegalStateException("A movimentação " + id + " deveria ter uma linha e tem " + entries.size() + ".");
    }
    return entries.getFirst();
  }
}
