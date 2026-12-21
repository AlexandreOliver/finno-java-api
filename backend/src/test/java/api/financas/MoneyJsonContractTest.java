package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.request.SaveTransferRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.enums.AccountType;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.json.JsonTest;
import tools.jackson.databind.json.JsonMapper;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Contrato monetário do JSON (ADR 0010), com o JsonMapper configurado pelo application.properties. */
@JsonTest
class MoneyJsonContractTest {
  private static final String ACCOUNT_ID = "00000000-0000-0000-0000-000000000001";
  private static final String OTHER_ACCOUNT_ID = "00000000-0000-0000-0000-000000000002";

  @Autowired
  private JsonMapper jsonMapper;

  @Test
  void readsIntegerCents() {
    var request = jsonMapper.readValue(transferJson("2350"), SaveTransferRequest.class);

    assertEquals(2350, request.amountCents());
  }

  @Test
  void rejectsDecimalValuesInsteadOfTruncatingThem() {
    assertThrows(Exception.class, () -> jsonMapper.readValue(transferJson("23.50"), SaveTransferRequest.class));
    assertThrows(Exception.class, () -> jsonMapper.readValue(transferJson("23.0"), SaveTransferRequest.class));
  }

  @Test
  void rejectsDecimalAmountsInTransactionsAndOpeningBalances() {
    String transaction = """
        {"description":"Mercado","type":"SAIDA","amountCents":10.5,"paidAt":"2026-12-20",
         "accountId":"%s","categoryId":"%s"}
        """.formatted(ACCOUNT_ID, OTHER_ACCOUNT_ID);
    String account = """
        {"label":"Nubank","type":"BANK","institutionName":null,"openingBalanceCents":-80.5}
        """;

    assertThrows(Exception.class, () -> jsonMapper.readValue(transaction, SaveTransactionRequest.class));
    assertThrows(Exception.class, () -> jsonMapper.readValue(account, CreateAccountRequest.class));
  }

  @Test
  void writesCentsAsIntegers() {
    String json = jsonMapper.writeValueAsString(
        new AccountResponse(UUID.fromString(ACCOUNT_ID), "Nubank", AccountType.BANK, null, -1550)
    );

    assertTrue(json.contains("\"balanceCents\":-1550"), json);
    assertFalse(json.contains("\"balance\":"), json);
  }

  private static String transferJson(String amount) {
    return """
        {"sourceAccountId":"%s","targetAccountId":"%s","amountCents":%s,"executedAt":"2026-12-20"}
        """.formatted(ACCOUNT_ID, OTHER_ACCOUNT_ID, amount);
  }
}
