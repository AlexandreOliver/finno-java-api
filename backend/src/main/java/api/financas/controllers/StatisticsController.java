package api.financas.controllers;

import api.financas.dtos.response.StatisticsResponse;
import api.financas.entity.UserEntity;
import api.financas.services.AnalysisService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.YearMonth;

/** Indicadores da análise financeira: gasto médio, gasto anual, taxa de poupança e reserva (ADR 0030). */
@RestController
@RequestMapping("/api/v1/statistics")
@RequiredArgsConstructor
public class StatisticsController {
  private final AnalysisService analysisService;

  /** Indicadores em relação ao mês ("2026-12"; o atual, quando ausente). */
  @GetMapping
  public StatisticsResponse statistics(
      @AuthenticationPrincipal UserEntity owner,
      @RequestParam(required = false) YearMonth month,
      @RequestParam(required = false) String timeZone
  ) {
    return analysisService.statistics(owner, month, timeZone);
  }
}
