package api.financas.controllers;

import api.financas.dtos.response.AccountBalanceHistoryResponse;
import api.financas.dtos.response.BalanceHistoryResponse;
import api.financas.dtos.response.MonthlySummaryResponse;
import api.financas.entity.UserEntity;
import api.financas.services.SummaryService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.YearMonth;

@RestController
@RequestMapping("/api/v1/summary")
@RequiredArgsConstructor
public class SummaryController {
  private final SummaryService summaryService;

  @GetMapping("/monthly")
  public MonthlySummaryResponse monthly(
      @AuthenticationPrincipal UserEntity owner,
      @RequestParam(required = false) @DateTimeFormat(pattern = "yyyy-MM") YearMonth month
  ) {
    return summaryService.monthly(owner, month);
  }

  @GetMapping("/balance-history")
  public BalanceHistoryResponse balanceHistory(
      @AuthenticationPrincipal UserEntity owner,
      @RequestParam(required = false) Integer year,
      @RequestParam(required = false) String timeZone
  ) {
    return summaryService.balanceHistory(owner, year, timeZone);
  }

  @GetMapping("/account-balance-history")
  public AccountBalanceHistoryResponse accountBalanceHistory(
      @AuthenticationPrincipal UserEntity owner,
      @RequestParam(required = false) Integer year,
      @RequestParam(required = false) String timeZone
  ) {
    return summaryService.accountBalanceHistory(owner, year, timeZone);
  }
}
