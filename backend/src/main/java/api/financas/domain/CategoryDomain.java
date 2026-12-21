package api.financas.domain;

import api.financas.enums.TransactionType;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;

import java.util.UUID;

@Data
@Builder
@AllArgsConstructor
public class CategoryDomain {
  private UUID id;
  private String label;
  private String description;
  private TransactionType appliesTo;
  /** Nulo nas categorias do sistema. */
  private UUID ownerId;
}
