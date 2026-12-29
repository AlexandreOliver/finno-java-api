package api.financas.controllers;

import api.financas.dtos.request.LoanRepaymentRequest;
import api.financas.dtos.request.LoanWriteOffRequest;
import api.financas.dtos.request.SaveLoanRequest;
import api.financas.dtos.response.LoanResponse;
import api.financas.entity.UserEntity;
import api.financas.services.LoanService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Empréstimos a outras pessoas (ADR 0041). Excluir usa as rotas de transferências e de transações. */
@RestController
@RequestMapping("/api/v1/loans")
@RequiredArgsConstructor
public class LoanController {
  private final LoanService loanService;

  @GetMapping
  public List<LoanResponse> findAll(@AuthenticationPrincipal UserEntity owner) {
    return loanService.findAll(owner);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public LoanResponse create(@AuthenticationPrincipal UserEntity owner, @Valid @RequestBody SaveLoanRequest request) {
    return loanService.create(owner, request);
  }

  @PostMapping("/{id}/repayments")
  @ResponseStatus(HttpStatus.CREATED)
  public LoanResponse repay(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @Valid @RequestBody LoanRepaymentRequest request
  ) {
    return loanService.repay(owner, id, request);
  }

  @PostMapping("/{id}/write-offs")
  @ResponseStatus(HttpStatus.CREATED)
  public LoanResponse writeOff(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @Valid @RequestBody LoanWriteOffRequest request
  ) {
    return loanService.writeOff(owner, id, request);
  }
}
