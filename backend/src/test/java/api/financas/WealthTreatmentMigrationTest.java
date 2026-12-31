package api.financas;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** A V20 (ADR 0043) mantém o tratamento de cada conta que já existe. Roda num schema separado, a partir da V19. */
@SpringBootTest
class WealthTreatmentMigrationTest {
  private static final String SCHEMA = "wealth_treatment_migration_test";

  @Autowired
  private DataSource dataSource;

  private JdbcTemplate jdbc;
  private final UUID owner = UUID.randomUUID();

  @Test
  void existingAccountsKeepTheirTreatment() {
    flyway("19").clean();
    flyway("19").migrate();
    jdbc = new JdbcTemplate(dataSource);
    jdbc.update("insert into " + SCHEMA + ".users (id, name, email, password, created_at, updated_at)"
        + " values (?, 'Pessoa', 'pessoa@example.com', 'x', now(), now())", owner);
    insert("BANK", "BANK", false, false);
    insert("CASH", "CASH", false, false);
    insert("CARD", "CREDIT_CARD", false, false);
    insert("RESERVE", "BANK", true, false);
    insert("LIQUID", "INVESTMENT", false, true);
    insert("INVESTED", "INVESTMENT", false, false);
    insert("RECEIVABLE", "RECEIVABLE", false, false);

    flyway("20").migrate();

    for (String label : new String[] {"BANK", "CASH", "CARD", "LIQUID"}) {
      assertEquals("AVAILABLE", treatmentOf(label), label);
    }
    for (String label : new String[] {"RESERVE", "INVESTED", "RECEIVABLE"}) {
      assertEquals("NET_WORTH_ONLY", treatmentOf(label), label);
    }
    for (String label : new String[] {"CARD", "RESERVE", "RECEIVABLE"}) {
      assertThrows(DataIntegrityViolationException.class, () -> jdbc.update(
          "update " + SCHEMA + ".accounts set wealth_treatment = 'OUTSIDE' where label = ?", label), label);
    }
  }

  private void insert(String label, String type, boolean reserve, boolean available) {
    Integer day = type.equals("CREDIT_CARD") ? 6 : null;
    jdbc.update("insert into " + SCHEMA + ".accounts (id, label, account_type, owner_id, balance, opening_balance, opened_on,"
        + " closing_day, due_day, emergency_reserve, counts_as_available, created_at, updated_at)"
        + " values (?, ?, ?, ?, 0, 0, '2026-01-01', ?, ?, ?, ?, now(), now())",
        UUID.randomUUID(), label, type, owner, day, day, reserve, available);
  }

  private String treatmentOf(String label) {
    return jdbc.queryForObject("select wealth_treatment from " + SCHEMA + ".accounts where label = ?", String.class, label);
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
