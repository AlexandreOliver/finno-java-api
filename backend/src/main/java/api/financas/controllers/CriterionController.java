package api.financas.controllers;

import api.financas.dtos.request.SaveCriterionRequest;
import api.financas.dtos.response.CriterionResponse;
import api.financas.entity.UserEntity;
import api.financas.services.CriterionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** Critérios da análise financeira (ADR 0028). */
@RestController
@RequestMapping("/api/v1/criteria")
@RequiredArgsConstructor
public class CriterionController {
  private final CriterionService criterionService;

  @GetMapping
  public List<CriterionResponse> findAll(@AuthenticationPrincipal UserEntity owner) {
    return criterionService.findAll(owner);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public CriterionResponse create(@AuthenticationPrincipal UserEntity owner, @Valid @RequestBody SaveCriterionRequest request) {
    return criterionService.create(owner, request);
  }

  @PutMapping("/{id}")
  public CriterionResponse update(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @Valid @RequestBody SaveCriterionRequest request
  ) {
    return criterionService.update(owner, id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@AuthenticationPrincipal UserEntity owner, @PathVariable UUID id) {
    criterionService.delete(owner, id);
  }
}
