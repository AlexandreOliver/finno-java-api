package api.financas.controllers;

import api.financas.dtos.request.ExpectRefundRequest;
import api.financas.dtos.request.SaveRefundRequest;
import api.financas.entity.UserEntity;
import api.financas.services.RefundService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Reembolsos de compras no cartão (ADR 0042). A listagem fica em {@code GET /api/v1/movements}. */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class RefundController {
  private final RefundService refundService;

  @PostMapping("/transactions/{id}/refunds")
  @ResponseStatus(HttpStatus.CREATED)
  public void create(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @Valid @RequestBody SaveRefundRequest request
  ) {
    refundService.create(owner, id, request);
  }

  @DeleteMapping("/refunds/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@AuthenticationPrincipal UserEntity owner, @PathVariable UUID id) {
    refundService.delete(owner, id);
  }

  @PutMapping("/transactions/{id}/expected-refund")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void expect(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @Valid @RequestBody ExpectRefundRequest request
  ) {
    refundService.expect(owner, id, request.amountCents());
  }

  @DeleteMapping("/transactions/{id}/expected-refund")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void stopExpecting(@AuthenticationPrincipal UserEntity owner, @PathVariable UUID id) {
    refundService.stopExpecting(owner, id);
  }
}
