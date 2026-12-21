package api.financas.services;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

/**
 * Data e hora local em que uma movimentação ou transferência aconteceu, com o fuso IANA
 * de quem a registrou (ADR 0011).
 */
final class OccurrenceTime {
  /** Folga para relógios de cliente e servidor levemente diferentes. */
  static final Duration CLOCK_TOLERANCE = Duration.ofMinutes(5);

  /** Limites usados quando o período não é informado; cabem no tipo timestamp do PostgreSQL. */
  static final LocalDateTime EARLIEST = LocalDateTime.of(1970, 1, 1, 0, 0);
  static final LocalDateTime LATEST = LocalDateTime.of(9999, 12, 31, 0, 0);

  private OccurrenceTime() {
  }

  /** Aceita só nomes da base IANA, como "America/Sao_Paulo" ou "UTC"; deslocamentos como "-03:00" não. */
  static ZoneId zone(String timeZone) {
    if (timeZone == null || !ZoneId.getAvailableZoneIds().contains(timeZone)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Informe um fuso horário IANA válido, como America/Sao_Paulo.");
    }
    return ZoneId.of(timeZone);
  }

  /** Guarda hora e minuto; segundos e frações são descartados. */
  static LocalDateTime toMinutes(LocalDateTime localDateTime) {
    return localDateTime.truncatedTo(ChronoUnit.MINUTES);
  }

  /** Recusa um momento que, no fuso informado, ainda não aconteceu (com a folga de relógio). */
  static void requireNotFuture(LocalDateTime localDateTime, ZoneId zone, String message) {
    Instant occurredAt = localDateTime.atZone(zone).toInstant();
    if (occurredAt.isAfter(Instant.now().plus(CLOCK_TOLERANCE))) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
  }

  static void requireOrderedPeriod(LocalDate from, LocalDate to) {
    if (from != null && to != null && from.isAfter(to)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A data inicial deve ser anterior à data final.");
    }
  }

  /** Início do dia {@code from}, em hora local; sem data, o começo de tudo. */
  static LocalDateTime startOf(LocalDate from) {
    return from == null ? EARLIEST : from.atStartOfDay();
  }

  /** Início do dia seguinte a {@code to}, em hora local, para um limite exclusivo; sem data, o fim de tudo. */
  static LocalDateTime endExclusiveOf(LocalDate to) {
    return to == null || !to.isBefore(LATEST.toLocalDate()) ? LATEST : to.plusDays(1).atStartOfDay();
  }
}
