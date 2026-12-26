# ADR 0039: Meses sem renda na previsão e no simulador

- Status: Adotada; altera a previsão e o simulador da [ADR 0037](0037-saldo-disponivel-reserva-e-investido.md) e o período avaliado da [ADR 0038](0038-metas-no-lugar-dos-criterios.md)

## Contexto

O usuário planeja o salário só alguns meses à frente, porque não tem garantia de continuar empregado, e avança o planejamento com o tempo. As despesas continuam planejadas sem data de fim. O simulador avaliava 12 meses: nos meses sem salário planejado o disponível ficava negativo, e toda compra era recusada, mesmo pequena. A tela ainda culpava a compra por uma falta que já existia.

O usuário também observou que a reserva de emergência serve para meses sem renda, e que a previsão deveria usá-la neles.

## Decisão

### O que é um mês sem renda

Um mês tem renda quando recebe, fora das contas da reserva e dos investimentos, **pelo menos um terço da receita mensal típica**. Assim, um rendimento ou uma venda pequena não vale como salário.

- A receita típica é a maior entre duas médias: a dos 6 meses encerrados e a dos meses do atual em diante. Meses que não recebem nada não entram nelas.
- Contam o lançado e, do mês atual em diante, os planejados pendentes.

### Previsão

Num mês sem renda, do atual em diante:

1. Não se supõe nada guardado, e a meta de poupança não é avaliada.
2. As despesas saem do disponível; o que falta sai da reserva, enquanto houver (`reserveUsedCents`).
3. Só quando a reserva acaba o disponível fica negativo.

É só uma previsão: nenhum lançamento é criado e os saldos reais não mudam. Nos meses com renda, a reserva continua intocável. O investido não é usado em nenhum caso.

### Simulador

- Julga a compra **até o último mês com renda** do período. Sem nenhuma renda prevista, só o mês atual.
- As parcelas que caem depois precisam caber no que sobra no fim desse mês: o disponível mais o que se guardaria nele. Se não couberem, a opção não é recomendada.
- Uma compra que faz usar mais a reserva num mês sem renda **dentro** do período julgado também não é recomendada.
- Mostra quantas parcelas caem sem renda planejada, quanto a mais sairia da reserva e se ela passaria a cobrir menos meses.
- Se o disponível já fica negativo sem a compra, continua sem recomendação, mas a mensagem diz que a falta já existia, em que mês e de quanto.

### Planejamento

Os meses sem renda continuam nos gráficos, com fundo listrado. Um texto diz quando a reserva entra em uso, até que mês cobre as despesas e, se acabar antes, quanto faltaria.

## Alternativas descartadas

- **Repetir o último salário nos meses seguintes.** Contaria com uma renda que o usuário disse não ter garantida.
- **Uma data de fim configurável no simulador.** Seria mais um campo para manter; o planejamento já diz até onde ele enxerga.
- **Esconder os meses sem renda.** O usuário perderia a visão de quanto tempo consegue ficar sem salário.
- **Ignorar as parcelas depois do período julgado.** Parcelar mais seria sempre a saída para uma compra que não cabe.
- **Contar qualquer receita como renda.** Um rendimento de centavos estenderia o julgamento.

## Consequências

- O simulador avança sozinho quando o usuário planeja mais meses de salário.
- Uma receita muito alta num mês só (como um bônus) aumenta a média e pode fazer um mês de receita baixa contar como sem renda.
- Quem tem renda muito irregular pode ver meses fracos marcados como sem renda.
- Durante a publicação, o Simulador e o Planejamento podem dar erro até o site e a API ficarem na mesma versão.
