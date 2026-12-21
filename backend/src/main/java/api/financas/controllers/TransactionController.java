package api.financas.controllers;

import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.request.TransactionSearchRequest;
import api.financas.dtos.response.TransactionPageResponse;
import api.financas.dtos.response.TransactionResponse;
import api.financas.entity.UserEntity;
import api.financas.enums.TransactionType;
import api.financas.services.TransactionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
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

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/transactions")
@RequiredArgsConstructor
public class TransactionController {
  private final TransactionService transactionService;

  @GetMapping
  public TransactionPageResponse findPage(
      @AuthenticationPrincipal UserEntity owner,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(required = false) TransactionType type,
      @RequestParam(required = false) UUID accountId,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String q,
      @RequestParam(required = false) Integer page,
      @RequestParam(required = false) Integer size
  ) {
    return transactionService.findPage(
        owner,
        new TransactionSearchRequest(from, to, type, accountId, categoryId, q, page, size)
    );
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public TransactionResponse create(
      @AuthenticationPrincipal UserEntity owner,
      @Valid @RequestBody SaveTransactionRequest request
  ) {
    return transactionService.create(owner, request);
  }

  @PutMapping("/{id}")
  public TransactionResponse update(
      @AuthenticationPrincipal UserEntity owner,
      @PathVariable UUID id,
      @Valid @RequestBody SaveTransactionRequest request
  ) {
    return transactionService.update(owner, id, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@AuthenticationPrincipal UserEntity owner, @PathVariable UUID id) {
    transactionService.delete(owner, id);
  }
}
