package api.financas.controllers;

import api.financas.dtos.request.SaveGoalRequest;
import api.financas.dtos.request.UpdateGoalRequest;
import api.financas.dtos.response.GoalProgressResponse;
import api.financas.dtos.response.GoalResponse;
import api.financas.entity.UserEntity;
import api.financas.enums.GoalChangeScope;
import api.financas.services.GoalService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.YearMonth;
import java.util.List;
import java.util.UUID;

/** Metas de gasto e de receita (ADR 0027). */
@RestController
@RequestMapping("/api/v1/goals")
@RequiredArgsConstructor
public class GoalController {
  private final GoalService goalService;

  /** As metas que valem no mês ("2026-12"): as mensais nele, as anuais no ano dele. */
  @GetMapping
  public List<GoalResponse> findAll(@AuthenticationPrincipal UserEntity owner, @RequestParam YearMonth month) {
    return goalService.findAll(owner, month);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public GoalResponse create(@AuthenticationPrincipal UserEntity owner, @Valid @RequestBody SaveGoalRequest request) {
    return goalService.create(owner, request);
  }

  @PutMapping("/{id}")
  public GoalResponse update(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @Valid @RequestBody UpdateGoalRequest request
  ) {
    return goalService.update(owner, id, request);
  }

  /** Tira a meta só do mês, encerra a partir dele ou, sem {@code scope} ou com {@code ALL}, a exclui de vez. */
  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @RequestParam(required = false) YearMonth month,
      @RequestParam(required = false) GoalChangeScope scope
  ) {
    goalService.delete(owner, id, month, scope);
  }

  /** Progresso das metas no mês ("2026-12"): as mensais nesse mês, as anuais no ano dele. */
  @GetMapping("/progress")
  public List<GoalProgressResponse> progress(
      @AuthenticationPrincipal UserEntity owner,
      @RequestParam YearMonth month,
      @RequestParam(required = false) String timeZone
  ) {
    return goalService.progress(owner, month, timeZone);
  }
}
