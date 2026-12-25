package api.financas.controllers;

import api.financas.dtos.request.SavePlannedItemRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.response.PlannedItemResponse;
import api.financas.dtos.response.PlannedOccurrenceResponse;
import api.financas.entity.UserEntity;
import api.financas.services.PlannedItemService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;

/** Receitas e despesas planejadas e as suas ocorrências (ADR 0026). */
@RestController
@RequestMapping("/api/v1/planned-items")
@RequiredArgsConstructor
public class PlannedItemController {
  private final PlannedItemService plannedItemService;

  @GetMapping
  public List<PlannedItemResponse> findAll(@AuthenticationPrincipal UserEntity owner) {
    return plannedItemService.findAll(owner);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public PlannedItemResponse create(
      @AuthenticationPrincipal UserEntity owner,
      @Valid @RequestBody SavePlannedItemRequest request
  ) {
    return plannedItemService.create(owner, request);
  }

  @PutMapping("/{id}")
  public PlannedItemResponse update(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @Valid @RequestBody SavePlannedItemRequest request
  ) {
    return plannedItemService.update(owner, id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@AuthenticationPrincipal UserEntity owner, @PathVariable UUID id) {
    plannedItemService.delete(owner, id);
  }

  /** Ocorrências de todos os planejados entre dois meses ("2026-12"), inclusive, até 24 meses. */
  @GetMapping("/occurrences")
  public List<PlannedOccurrenceResponse> occurrences(
      @AuthenticationPrincipal UserEntity owner,
      @RequestParam YearMonth from,
      @RequestParam YearMonth to,
      @RequestParam(required = false) String timeZone
  ) {
    return plannedItemService.occurrences(owner, from, to, timeZone);
  }

  /** Lança a ocorrência: cria a receita ou a despesa e a liga à ocorrência. */
  @PostMapping("/{id}/occurrences/{dueOn}/realize")
  @ResponseStatus(HttpStatus.CREATED)
  public PlannedOccurrenceResponse realize(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueOn,
      @Valid @RequestBody SaveTransactionRequest request
  ) {
    return plannedItemService.realize(owner, id, dueOn, request.timeZone(), request);
  }

  @PostMapping("/{id}/occurrences/{dueOn}/skip")
  public PlannedOccurrenceResponse skip(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueOn,
      @RequestParam(required = false) String timeZone
  ) {
    return plannedItemService.skip(owner, id, dueOn, timeZone);
  }

  /** Desfaz o pulo de uma ocorrência, que volta a ficar pendente. */
  @DeleteMapping("/{id}/occurrences/{dueOn}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void reopen(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dueOn
  ) {
    plannedItemService.reopen(owner, id, dueOn);
  }
}
