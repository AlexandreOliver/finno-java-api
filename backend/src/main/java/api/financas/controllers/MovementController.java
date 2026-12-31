package api.financas.controllers;

import api.financas.dtos.request.MovementSearchRequest;
import api.financas.dtos.response.MovementPageResponse;
import api.financas.entity.UserEntity;
import api.financas.enums.MovementKind;
import api.financas.services.MovementService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Lista unificada de receitas, despesas, transferências e reembolsos (ADRs 0021 e 0042). */
@RestController
@RequestMapping("/api/v1/movements")
@RequiredArgsConstructor
public class MovementController {
  private final MovementService movementService;

  @GetMapping
  public MovementPageResponse findPage(
      @AuthenticationPrincipal UserEntity owner,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(required = false) MovementKind type,
      @RequestParam(name = "accountId", required = false) List<UUID> accountIds,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String q,
      @RequestParam(required = false) Integer page,
      @RequestParam(required = false) Integer size,
      @RequestParam(defaultValue = "false") boolean awaitingRefund,
      @RequestParam(required = false) String timeZone
  ) {
    return movementService.findPage(
        owner,
        new MovementSearchRequest(from, to, type, accountIds, categoryId, q, page, size, awaitingRefund, timeZone)
    );
  }
}
