package api.financas;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.ResultSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A V7 (ADR 0020) roda sobre dados que já existem em produção. Este teste monta o esquema até a
 * V6 num schema separado, grava dados como a versão anterior gravava, aplica a V7 e confere o
 * livro-razão resultante. A V8 (ADR 0024) apaga as cópias antigas, depois da conferência em
 * {@code docs/sql/conferir-legacy.sql}, que também é testada aqui.
 */
@SpringBootTest
class LedgerMigrationTest {
  private static final String SCHEMA = "ledger_migration_test";

  @Autowired
  private DataSource dataSource;

  private JdbcTemplate jdbc;

  private final UUID owner = UUID.randomUUID();
  private final UUID bank = UUID.randomUUID();
  private final UUID wallet = UUID.randomUUID();
  private final UUID income = UUID.randomUUID();
  private final UUID expense = UUID.randomUUID();
  private final UUID transfer = UUID.randomUUID();

  @BeforeEach
  void migrateToV6() {
    flyway("6").clean();
    flyway("6").migrate();
    jdbc = new JdbcTemplate(dataSource);
  }

  @Test
  void copiesTransactionsAndTransfersIntoTheLedgerKeepingTheirIds() {
    // Banco: abre com 1.000, recebe 5.000, envia 2.000 = 4.000. Carteira: abre com 0, gasta 300, recebe 2.000 = 1.700.
    insertV6Data(400_000, 170_000);

    flyway("7").migrate();

    assertEquals(3, count("movements"));
    assertEquals(4, count("ledger_entries"));

    Map<String, Object> salary = row("select * from %s.movements where id = ?", income);
    assertEquals("ENTRADA", salary.get("kind"));
    assertEquals(owner, salary.get("owner_id"));
    assertEquals(500_000, salary.get("amount"));
    assertEquals(List.of(500_000), entryAmounts(income));

    assertEquals(List.of(-30_000), entryAmounts(expense));

    Map<String, Object> moved = row("select * from %s.movements where id = ?", transfer);
    assertEquals("TRANSFERENCIA", moved.get("kind"));
    assertNull(moved.get("category_id"));
    assertEquals("Saque", moved.get("description"));
    assertEquals(List.of(-200_000, 200_000), entryAmounts(transfer));
    assertEquals(bank, jdbc.queryForObject(
        "select account_id from " + SCHEMA + ".ledger_entries where movement_id = ? and amount < 0", UUID.class, transfer));

    // As tabelas antigas ficam guardadas, mas sem chaves estrangeiras: a categoria do gasto pode sumir.
    assertEquals(2, count("legacy_transactions"));
    assertEquals(1, count("legacy_transfers"));
    jdbc.update("delete from " + SCHEMA + ".movements where id = ?", expense);
    assertEquals(3, count("ledger_entries"), "as linhas saem junto com o cabeçalho");
    jdbc.update("delete from " + SCHEMA + ".categories where owner_id = ?", owner);
  }

  @Test
  void theLegacyCheckCountsOnlyWhatChangedAfterTheMigration() throws Exception {
    insertV6Data(400_000, 170_000);
    flyway("7").migrate();
    assertEquals(Map.of(
        "conta_com_saldo_diferente_do_livro", 0L,
        "transacao_copia_alterada_depois", 0L,
        "transacao_copia_excluida_depois", 0L,
        "transferencia_copia_alterada_depois", 0L,
        "transferencia_copia_excluida_depois", 0L
    ), legacyCheck());

    // Depois da V7, o usuário edita a receita e exclui a transferência pela API.
    jdbc.update("update " + SCHEMA + ".movements set description = 'Salário de dezembro' where id = ?", income);
    jdbc.update("delete from " + SCHEMA + ".movements where id = ?", transfer);
    jdbc.update("update " + SCHEMA + ".accounts set balance = balance + 200000 where id = ?", bank);
    jdbc.update("update " + SCHEMA + ".accounts set balance = balance - 200000 where id = ?", wallet);

    Map<String, Long> check = legacyCheck();
    assertEquals(0L, check.get("conta_com_saldo_diferente_do_livro"));
    assertEquals(1L, check.get("transacao_copia_alterada_depois"));
    assertEquals(1L, check.get("transferencia_copia_excluida_depois"));
  }

  @Test
  void v8DropsTheLegacyTablesAndKeepsTheLedger() {
    insertV6Data(400_000, 170_000);
    flyway("8").migrate();

    assertFalse(tableExists("legacy_transactions"));
    assertFalse(tableExists("legacy_transfers"));
    assertEquals(3, count("movements"));
    assertEquals(4, count("ledger_entries"));
  }

  @Test
  void failsWithoutApplyingAnythingWhenAStoredBalanceDoesNotMatchTheLedger() {
    insertV6Data(400_000, 999);

    FlywayException exception = assertThrows(FlywayException.class, () -> flyway("7").migrate());

    assertTrue(exception.getMessage().contains("Livro-razão"), exception.getMessage());
    assertEquals(0, jdbc.queryForObject(
        "select count(*) from information_schema.tables where table_schema = ? and table_name = 'movements'",
        Integer.class, SCHEMA));
    assertEquals(2, count("transactions"));
  }

  private void insertV6Data(int bankBalance, int walletBalance) {
    String s = SCHEMA + ".";
    UUID food = UUID.randomUUID();
    UUID salaryCategory = jdbc.queryForObject(
        "select id from " + s + "categories where label = 'Salário' and owner_id is null", UUID.class);
    jdbc.update("insert into " + s + "users (id, name, email, password, created_at, updated_at)"
        + " values (?, 'Pessoa', 'pessoa@example.com', 'x', now(), now())", owner);
    jdbc.update("insert into " + s + "categories (id, owner_id, label, description, applies_to)"
        + " values (?, ?, 'Feira', 'Feira da semana', 'SAIDA')", food, owner);
    insertAccount(bank, "BANK", "Banco Exemplo", bankBalance, 100_000);
    insertAccount(wallet, "CASH", null, walletBalance, 0);
    jdbc.update("insert into " + s + "transactions (id, account_id, category_id, type, description, amount, paid_at, time_zone)"
        + " values (?, ?, ?, 'ENTRADA', 'Salário', 500000, '2026-12-05 09:00', 'America/Sao_Paulo')",
        income, bank, salaryCategory);
    jdbc.update("insert into " + s + "transactions (id, account_id, category_id, type, description, amount, paid_at, time_zone)"
        + " values (?, ?, ?, 'SAIDA', 'Feira', 30000, '2026-12-06 08:00', 'America/Sao_Paulo')",
        expense, wallet, food);
    jdbc.update("insert into " + s + "transfers (id, source_account_id, target_account_id, amount, description, executed_at, time_zone, created_at)"
        + " values (?, ?, ?, 200000, 'Saque', '2026-12-07 10:00', 'America/Sao_Paulo', now())",
        transfer, bank, wallet);
  }

  private void insertAccount(UUID id, String type, String institution, int balance, int openingBalance) {
    jdbc.update("insert into " + SCHEMA + ".accounts (id, owner_id, label, account_type, institution_name, balance,"
        + " opening_balance, opened_on, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?, '2026-12-01', now(), now())",
        id, owner, type.equals("BANK") ? "Conta" : "Carteira", type, institution, balance, openingBalance);
  }

  private List<Integer> entryAmounts(UUID movementId) {
    return jdbc.queryForList(
        "select amount from " + SCHEMA + ".ledger_entries where movement_id = ? order by amount", Integer.class, movementId);
  }

  /** Roda a consulta de docs/sql no schema do teste e devolve cada verificação com a quantidade. */
  private Map<String, Long> legacyCheck() throws Exception {
    String sql = Files.readString(Path.of("..", "docs", "sql", "conferir-legacy.sql"));
    return jdbc.execute((java.sql.Connection connection) -> {
      try (var statement = connection.createStatement()) {
        statement.execute("set search_path to " + SCHEMA);
        Map<String, Long> result = new LinkedHashMap<>();
        try (ResultSet rows = statement.executeQuery(sql)) {
          while (rows.next()) {
            result.put(rows.getString("verificacao"), rows.getLong("quantidade"));
          }
        }
        statement.execute("reset search_path");
        return result;
      }
    });
  }

  private boolean tableExists(String table) {
    return Boolean.TRUE.equals(jdbc.queryForObject(
        "select exists (select 1 from information_schema.tables where table_schema = ? and table_name = ?)",
        Boolean.class, SCHEMA, table));
  }

  private Map<String, Object> row(String sql, UUID id) {
    return jdbc.queryForMap(sql.formatted(SCHEMA), id);
  }

  private int count(String table) {
    return jdbc.queryForObject("select count(*) from " + SCHEMA + "." + table, Integer.class);
  }

  private Flyway flyway(String target) {
    return Flyway.configure()
        .dataSource(dataSource)
        .schemas(SCHEMA)
        .locations("classpath:db/migration")
        .target(target)
        .cleanDisabled(false)
        .load();
  }
}
