package api.financas.controllers;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.UpdateAccountRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.CardInvoicesResponse;
import api.financas.entity.UserEntity;
import api.financas.services.AccountService;
import api.financas.services.CardInvoiceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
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

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/accounts")
@RequiredArgsConstructor
public class AccountController {
  private final AccountService accountService;
  private final CardInvoiceService cardInvoiceService;

  @GetMapping
  public List<AccountResponse> findAll(@AuthenticationPrincipal UserEntity owner) {
    return accountService.findAll(owner);
  }

  /** Faturas de um cartão de crédito, calculadas das linhas do livro-razão (ADR 0025). */
  @GetMapping("/{id}/invoices")
  public CardInvoicesResponse invoices(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @RequestParam(required = false) String timeZone
  ) {
    return cardInvoiceService.invoices(owner, id, timeZone);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public AccountResponse create(
      @AuthenticationPrincipal UserEntity owner,
      @Valid @RequestBody CreateAccountRequest request
  ) {
    return accountService.create(owner, request);
  }

  @PutMapping("/{id}")
  public AccountResponse update(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @Valid @RequestBody UpdateAccountRequest request
  ) {
    return accountService.update(owner, id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@AuthenticationPrincipal UserEntity owner, @PathVariable UUID id) {
    accountService.delete(owner, id);
  }
}
