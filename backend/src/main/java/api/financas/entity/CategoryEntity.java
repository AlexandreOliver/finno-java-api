package api.financas.entity;

import api.financas.enums.TransactionType;
import jakarta.persistence.*;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.UUID;

/**
 * Categoria de movimentação (ADR 0008). Sem dono, é uma categoria do sistema, visível
 * para todos; com dono, só existe para aquele usuário.
 */
@Data
@NoArgsConstructor
@Entity
@Table(name = "categories")
public class CategoryEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @Size(min = 2, max = 50)
  @Column(nullable = false)
  private String label;

  @Size(min = 2, max = 200)
  @Column(nullable = false)
  private String description;

  @Enumerated(EnumType.STRING)
  @Column(name = "applies_to", nullable = false)
  private TransactionType appliesTo;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "owner_id")
  private UserEntity owner;

  public boolean isSystem() {
    return owner == null;
  }
}
