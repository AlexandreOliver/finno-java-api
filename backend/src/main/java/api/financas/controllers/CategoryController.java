package api.financas.controllers;

import api.financas.dtos.request.CreateCategoryRequest;
import api.financas.dtos.request.SetEssentialCategoryRequest;
import api.financas.dtos.response.CategoryResponse;
import api.financas.entity.UserEntity;
import api.financas.services.CategoryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/categories")
@RequiredArgsConstructor
public class CategoryController {
  private final CategoryService categoryService;

  @GetMapping
  public List<CategoryResponse> findAll(@AuthenticationPrincipal UserEntity owner) {
    return categoryService.findAll(owner);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public CategoryResponse create(
      @AuthenticationPrincipal UserEntity owner,
      @Valid @RequestBody CreateCategoryRequest request
  ) {
    return categoryService.create(owner, request);
  }

  @PutMapping("/{id}/essential")
  public CategoryResponse setEssential(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @Valid @RequestBody SetEssentialCategoryRequest request
  ) {
    return categoryService.setEssential(owner, id, request.essential());
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@AuthenticationPrincipal UserEntity owner, @PathVariable UUID id) {
    categoryService.delete(owner, id);
  }
}
