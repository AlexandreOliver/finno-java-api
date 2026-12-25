package api.financas;

import api.financas.dtos.request.CreateCategoryRequest;
import api.financas.entity.CategoryEntity;
import api.financas.entity.UserEntity;
import api.financas.enums.TransactionType;
import api.financas.persistence.CategoryRepository;
import api.financas.persistence.GoalRepository;
import api.financas.persistence.PlannedItemRepository;
import api.financas.persistence.MovementRepository;
import api.financas.services.CategoryService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CategoryServiceTest {
  @Mock
  private CategoryRepository categoryRepository;

  @Mock
  private MovementRepository movementRepository;

  @Mock
  private PlannedItemRepository plannedItemRepository;

  @Mock
  private GoalRepository goalRepository;

  @InjectMocks
  private CategoryService categoryService;

  @Test
  void listsSystemAndOwnCategoriesMarkingWhichAreCustom() {
    UserEntity owner = owner();
    CategoryEntity system = category("Moradia", TransactionType.SAIDA, null);
    CategoryEntity own = category("Pet", TransactionType.SAIDA, owner);
    when(categoryRepository.findAllVisibleTo(owner.getId())).thenReturn(List.of(system, own));

    var result = categoryService.findAll(owner);

    assertEquals(2, result.size());
    assertEquals("Moradia", result.get(0).label());
    assertEquals("Moradia", result.get(0).description());
    assertFalse(result.get(0).custom());
    assertEquals("Pet", result.get(1).label());
    assertTrue(result.get(1).custom());
  }

  @Test
  void createsCategoryForTheUserWithNormalizedLabel() {
    UserEntity owner = owner();
    when(categoryRepository.existsVisibleWithLabel(owner.getId(), "Pet shop")).thenReturn(false);
    when(categoryRepository.saveAndFlush(any(CategoryEntity.class))).thenAnswer(invocation -> {
      CategoryEntity category = invocation.getArgument(0);
      category.setId(UUID.randomUUID());
      return category;
    });

    var response = categoryService.create(owner, new CreateCategoryRequest("  Pet   shop ", " Ração e  banho ", TransactionType.SAIDA));

    ArgumentCaptor<CategoryEntity> captor = ArgumentCaptor.forClass(CategoryEntity.class);
    verify(categoryRepository).saveAndFlush(captor.capture());
    assertEquals("Pet shop", captor.getValue().getLabel());
    assertEquals("Ração e banho", captor.getValue().getDescription());
    assertSame(owner, captor.getValue().getOwner());
    assertEquals(TransactionType.SAIDA, response.appliesTo());
    assertTrue(response.custom());
  }

  @Test
  void rejectsLabelAlreadyUsedBySystemOrUserWithConflict() {
    UserEntity owner = owner();
    when(categoryRepository.existsVisibleWithLabel(owner.getId(), "moradia")).thenReturn(true);

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> categoryService.create(owner, new CreateCategoryRequest("moradia", "Casa", TransactionType.SAIDA))
    );

    assertEquals(409, exception.getStatusCode().value());
    verify(categoryRepository, never()).saveAndFlush(any());
  }

  @Test
  void turnsConcurrentDuplicateIntoConflict() {
    UserEntity owner = owner();
    when(categoryRepository.existsVisibleWithLabel(owner.getId(), "Pet")).thenReturn(false);
    when(categoryRepository.saveAndFlush(any(CategoryEntity.class)))
        .thenThrow(new DataIntegrityViolationException("uq_categories_owner_label"));

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> categoryService.create(owner, new CreateCategoryRequest("Pet", "Animais", TransactionType.SAIDA))
    );

    assertEquals(409, exception.getStatusCode().value());
  }

  @Test
  void rejectsLabelThatBecomesTooShortAfterTrimming() {
    UserEntity owner = owner();

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> categoryService.create(owner, new CreateCategoryRequest(" a ", "Curta demais", TransactionType.SAIDA))
    );

    assertEquals(400, exception.getStatusCode().value());
    verify(categoryRepository, never()).saveAndFlush(any());
  }

  @Test
  void rejectsDescriptionThatBecomesTooShortAfterTrimming() {
    UserEntity owner = owner();

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> categoryService.create(owner, new CreateCategoryRequest("Pet", " x ", TransactionType.SAIDA))
    );

    assertEquals(400, exception.getStatusCode().value());
    verify(categoryRepository, never()).saveAndFlush(any());
  }

  @Test
  void deletesOwnUnusedCategory() {
    UserEntity owner = owner();
    CategoryEntity own = category("Pet", TransactionType.SAIDA, owner);
    when(categoryRepository.findVisibleById(own.getId(), owner.getId())).thenReturn(Optional.of(own));
    when(movementRepository.existsByCategory_Id(own.getId())).thenReturn(false);

    categoryService.delete(owner, own.getId());

    verify(categoryRepository).delete(own);
  }

  @Test
  void refusesToDeleteCategoryInUse() {
    UserEntity owner = owner();
    CategoryEntity own = category("Pet", TransactionType.SAIDA, owner);
    when(categoryRepository.findVisibleById(own.getId(), owner.getId())).thenReturn(Optional.of(own));
    when(movementRepository.existsByCategory_Id(own.getId())).thenReturn(true);

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> categoryService.delete(owner, own.getId())
    );

    assertEquals(409, exception.getStatusCode().value());
    verify(categoryRepository, never()).delete(any());
  }

  @Test
  void refusesToDeleteSystemCategory() {
    UserEntity owner = owner();
    CategoryEntity system = category("Moradia", TransactionType.SAIDA, null);
    when(categoryRepository.findVisibleById(system.getId(), owner.getId())).thenReturn(Optional.of(system));

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> categoryService.delete(owner, system.getId())
    );

    assertEquals(403, exception.getStatusCode().value());
    verify(categoryRepository, never()).delete(any());
  }

  @Test
  void treatsAnotherUsersCategoryAsMissingOnDelete() {
    UserEntity owner = owner();
    UUID foreignId = UUID.randomUUID();
    when(categoryRepository.findVisibleById(foreignId, owner.getId())).thenReturn(Optional.empty());

    ResponseStatusException exception = assertThrows(
        ResponseStatusException.class,
        () -> categoryService.delete(owner, foreignId)
    );

    assertEquals(404, exception.getStatusCode().value());
    verify(categoryRepository, never()).delete(any());
  }

  private static UserEntity owner() {
    UserEntity owner = new UserEntity();
    owner.setId(UUID.randomUUID());
    return owner;
  }

  private static CategoryEntity category(String label, TransactionType appliesTo, UserEntity owner) {
    CategoryEntity category = new CategoryEntity();
    category.setId(UUID.randomUUID());
    category.setLabel(label);
    category.setDescription(label);
    category.setAppliesTo(appliesTo);
    category.setOwner(owner);
    return category;
  }
}
