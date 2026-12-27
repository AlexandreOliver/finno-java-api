package api.financas.services;

import api.financas.dtos.request.CreateCategoryRequest;
import api.financas.dtos.response.CategoryResponse;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.GoalRepository;
import api.financas.persistence.MovementRepository;
import api.financas.persistence.PlannedItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Categorias do sistema e do usuário (ADR 0008). */
@Service
@RequiredArgsConstructor
public class CategoryService {
  private static final String DUPLICATED_LABEL = "Já existe uma categoria com esse nome.";

  private final CategoryRepository categoryRepository;
  private final MovementRepository movementRepository;
  private final PlannedItemRepository plannedItemRepository;
  private final GoalRepository goalRepository;

  @Transactional(readOnly = true)
  public List<CategoryResponse> findAll(UserEntity owner) {
    Set<UUID> essential = categoryRepository.findEssentialIds(owner.getId());
    return categoryRepository.findAllVisibleTo(owner.getId())
        .stream()
        .map(category -> toResponse(category, essential.contains(category.getId())))
        .toList();
  }

  @Transactional
  public CategoryResponse create(UserEntity owner, CreateCategoryRequest request) {
    String label = TextNormalizer.normalize(request.label());
    if (label.length() < 2) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A categoria precisa ter pelo menos 2 caracteres.");
    }
    String description = TextNormalizer.normalize(request.description());
    if (description.length() < 2) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A descrição precisa ter pelo menos 2 caracteres.");
    }
    if (categoryRepository.existsVisibleWithLabel(owner.getId(), label)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, DUPLICATED_LABEL);
    }

    CategoryEntity category = new CategoryEntity();
    category.setLabel(label);
    category.setDescription(description);
    category.setAppliesTo(request.appliesTo());
    category.setOwner(owner);
    try {
      // saveAndFlush faz o índice único agir aqui, caso outra requisição crie o mesmo nome.
      return toResponse(categoryRepository.saveAndFlush(category), false);
    } catch (DataIntegrityViolationException exception) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, DUPLICATED_LABEL);
    }
  }

  /** Marca ou desmarca uma categoria de despesa, do sistema ou do usuário, como essencial para ele (ADR 0040). */
  @Transactional
  public CategoryResponse setEssential(UserEntity owner, UUID categoryId, boolean essential) {
    CategoryEntity category = categoryRepository.findVisibleById(categoryId, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada."));
    if (category.getAppliesTo() != TransactionType.SAIDA) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Só categorias de despesa podem ser essenciais.");
    }
    if (essential) {
      categoryRepository.markEssential(owner.getId(), categoryId);
    } else {
      categoryRepository.unmarkEssential(owner.getId(), categoryId);
    }
    return toResponse(category, essential);
  }

  @Transactional
  public void delete(UserEntity owner, UUID categoryId) {
    CategoryEntity category = categoryRepository.findVisibleById(categoryId, owner.getId())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Categoria não encontrada."));
    if (category.isSystem()) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Categorias padrão não podem ser excluídas.");
    }
    if (movementRepository.existsByCategory_Id(categoryId)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "A categoria está em uso por movimentações.");
    }
    if (plannedItemRepository.existsByCategory_Id(categoryId)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "A categoria está em uso por receitas ou despesas planejadas.");
    }
    if (goalRepository.existsByCategory_Id(categoryId)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "A categoria tem uma meta. Exclua a meta antes.");
    }
    categoryRepository.delete(category);
  }

  private static CategoryResponse toResponse(CategoryEntity category, boolean essential) {
    return new CategoryResponse(
        category.getId(),
        category.getLabel(),
        category.getDescription(),
        category.getAppliesTo(),
        !category.isSystem(),
        essential
    );
  }
}
