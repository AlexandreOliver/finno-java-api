package api.financas;

import api.financas.dtos.request.CreateAccountRequest;
import api.financas.dtos.request.SaveTransactionRequest;
import api.financas.dtos.request.SaveTransferRequest;
import api.financas.dtos.response.AccountResponse;
import api.financas.dtos.response.TransferResponse;
import api.financas.enums.AccountType;
import api.financas.enums.WealthTreatment;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.json.JsonTest;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Contrato do JSON: valores em centavos (ADR 0010) e data e hora local com fuso (ADR 0011),
 * com o JsonMapper configurado pelo application.properties.
 */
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
        {"description":"Mercado","type":"SAIDA","amountCents":10.5,"paidAt":"2026-12-20T14:35","timeZone":"America/Sao_Paulo",
         "accountId":"%s","categoryId":"%s"}
        """.formatted(ACCOUNT_ID, OTHER_ACCOUNT_ID);
    String account = """
        {"label":"Nubank","type":"BANK","institutionName":null,"openingBalanceCents":-80.5,"openedOn":"2026-01-15"}
        """;

    assertThrows(Exception.class, () -> jsonMapper.readValue(transaction, SaveTransactionRequest.class));
    assertThrows(Exception.class, () -> jsonMapper.readValue(account, CreateAccountRequest.class));
  }

  @Test
  void writesCentsAsIntegers() {
    String json = jsonMapper.writeValueAsString(
        new AccountResponse(UUID.fromString(ACCOUNT_ID), "Nubank", AccountType.BANK, null, -1550, 0, 2000,
            LocalDate.of(2026, 1, 15), null, null, false, false, WealthTreatment.AVAILABLE)
    );

    assertTrue(json.contains("\"balanceCents\":-1550"), json);
    assertTrue(json.contains("\"openingBalanceCents\":2000"), json);
    assertTrue(json.contains("\"openedOn\":\"2026-01-15\""), json);
    assertFalse(json.contains("\"balance\":"), json);
  }

  @Test
  void readsAndWritesLocalDateTimeWithoutOffset() {
    var request = jsonMapper.readValue(transferJson("100"), SaveTransferRequest.class);
    assertEquals(LocalDateTime.of(2026, 12, 20, 14, 35), request.executedAt());
    assertEquals("America/Sao_Paulo", request.timeZone());

    String json = jsonMapper.writeValueAsString(new TransferResponse(
        UUID.fromString(ACCOUNT_ID), UUID.fromString(ACCOUNT_ID), "Nubank", AccountType.BANK,
        UUID.fromString(OTHER_ACCOUNT_ID), "Espécie", AccountType.CASH, 100, null,
        LocalDateTime.of(2026, 12, 20, 14, 35), "America/Sao_Paulo", null, null
    ));
    assertTrue(json.contains("\"executedAt\":\"2026-12-20T14:35\""), json);
    assertTrue(json.contains("\"timeZone\":\"America/Sao_Paulo\""), json);
  }

  private static String transferJson(String amount) {
    return """
        {"sourceAccountId":"%s","targetAccountId":"%s","amountCents":%s,
         "executedAt":"2026-12-20T14:35","timeZone":"America/Sao_Paulo"}
        """.formatted(ACCOUNT_ID, OTHER_ACCOUNT_ID, amount);
  }
}
