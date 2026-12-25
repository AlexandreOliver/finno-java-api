package api.financas.controllers;

import api.financas.dtos.request.SimulationRequest;
import api.financas.dtos.response.ProjectionResponse;
import api.financas.dtos.response.SimulationResponse;
import api.financas.entity.UserEntity;
import api.financas.services.AnalysisService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.YearMonth;

/** Análise financeira: projeção com os critérios e simulação de compras (ADR 0028). */
@RestController
@RequestMapping("/api/v1/analysis")
@RequiredArgsConstructor
public class AnalysisController {
  private final AnalysisService analysisService;

  /** Projeção mês a mês a partir de {@code from} ("2026-12"; o mês atual, quando ausente). */
  @GetMapping("/projection")
  public ProjectionResponse projection(
      @AuthenticationPrincipal UserEntity owner,
      @RequestParam(required = false) YearMonth from,
      @RequestParam(required = false) Integer months,
      @RequestParam(required = false) String timeZone
  ) {
    return analysisService.projection(owner, from, months, timeZone);
  }

  /** Simula uma compra em 1x, 2x, 3x... e recomenda o número de parcelas. */
  @PostMapping("/simulation")
  public SimulationResponse simulate(
      @AuthenticationPrincipal UserEntity owner,
      @RequestParam(required = false) String timeZone,
      @Valid @RequestBody SimulationRequest request
  ) {
    return analysisService.simulate(owner, request, timeZone);
  }
}
