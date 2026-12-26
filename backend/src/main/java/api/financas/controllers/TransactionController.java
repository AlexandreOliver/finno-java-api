package api.financas.controllers;

import api.financas.dtos.request.ChangeCategoryRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.response.TransactionResponse;
import api.financas.entity.UserEntity;
import api.financas.services.TransactionService;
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

/**
 * Cadastro, edição e exclusão de receitas e despesas. A listagem fica em {@code GET /api/v1/movements},
 * com as transferências (ADRs 0021 e 0023).
 */
@RestController
@RequestMapping("/api/v1/transactions")
@RequiredArgsConstructor
public class TransactionController {
  private final TransactionService transactionService;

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

  /** Troca a categoria de várias de uma vez: ou todas mudam, ou nenhuma (ADR 0035). */
  @PutMapping("/category")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void changeCategory(
      @AuthenticationPrincipal UserEntity owner,
      @Valid @RequestBody ChangeCategoryRequest request
  ) {
    transactionService.changeCategory(owner, request);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@AuthenticationPrincipal UserEntity owner, @PathVariable UUID id) {
    transactionService.delete(owner, id);
  }
}
