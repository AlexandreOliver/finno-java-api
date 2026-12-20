package api.financas.controllers;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.entity.UserEntity;
import api.financas.services.AccountService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/accounts")
@RequiredArgsConstructor
public class AccountController {
  private final AccountService accountService;

  @GetMapping
  public List<AccountResponse> findAll(@AuthenticationPrincipal UserEntity owner) {
    return accountService.findAll(owner);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public AccountResponse create(
      @AuthenticationPrincipal UserEntity owner,
      @Valid @RequestBody CreateAccountRequest request
  ) {
    return accountService.create(owner, request);
  }
}
