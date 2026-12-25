package api.financas.dtos.response;

import api.financas.enums.TransactionType;

import java.util.List;
import java.util.UUID;

/**
 * Quanto foi lançado em cada categoria, mês a mês, em dois anos: o pedido e o anterior (ADR 0031).
 * Cada parcela conta no mês dela; os valores são positivos, em centavos.
 *
 * @param year         o ano pedido
 * @param type         receitas ({@code ENTRADA}) ou despesas ({@code SAIDA})
 * @param currentMonth o mês de hoje no fuso de quem pede, como "2026-12": os meses antes dele estão completos
 * @param firstMonth   o mês da conta aberta primeiro, como "2026-09", ou nulo sem contas: as médias
 *                     ignoram os meses antes dele
 * @param categories   as categorias com algum lançamento nos dois anos, da maior soma no ano pedido
 *                     para a menor
 */
public record CategoryStatisticsResponse(
    int year,
    TransactionType type,
    String currentMonth,
    String firstMonth,
    List<Item> categories
) {
  /**
   * @param months 24 somas: de janeiro do ano anterior a dezembro do ano pedido
   */
  public record Item(UUID categoryId, String categoryLabel, List<Long> months) { }
}
