package api.financas.controllers;

import api.financas.dtos.response.DailyBudgetResponse;
import api.financas.entity.UserEntity;
import api.financas.services.DailyBudgetService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.YearMonth;

/** O calendário de limite diário de gasto (ADR 0036). */
@RestController
@RequestMapping("/api/v1/daily-budget")
@RequiredArgsConstructor
public class DailyBudgetController {
  private final DailyBudgetService dailyBudgetService;

  /** O mês ("2026-12"), dia a dia: limite, gasto, contas separadas e lançamentos. */
  @GetMapping
  public DailyBudgetResponse monthly(
      @AuthenticationPrincipal UserEntity owner,
      @RequestParam(required = false) YearMonth month,
      @RequestParam(required = false) String timeZone
  ) {
    return dailyBudgetService.monthly(owner, month, timeZone);
  }
}
