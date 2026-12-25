# ADR 0029: Menu lateral no celular

- Status: Adotada

## Contexto

No celular, as seções ficavam numa linha só no topo, com o ícone acima do nome ("Planejamento" aparecia como "Planejar"). Com o Simulador e a Análise financeira ([ADR 0028](0028-criterios-projecao-e-simulacao.md)), passaram a ser sete seções, e o usuário achou os itens espremidos. Ele pediu um painel lateral, como no computador.

## Decisão

- No computador, nada muda: o menu fica fixo à esquerda.
- No celular (abaixo de `lg`), uma barra no topo tem o botão ☰ ("Abrir o menu"), a marca e o nome da seção atual. O botão abre, pela esquerda e por cima da tela, o **mesmo conteúdo** do menu do computador: as seções, "Olá, nome", o saldo total e "Sair".
- O painel se comporta como o painel lateral dos formulários ([ADR 0022](0022-tela-de-contas-e-painel-lateral.md)): fecha com Esc, com o "×" ou clicando fora; prende o Tab; ao abrir, foca a seção atual; ao fechar, devolve o foco ao botão. Escolher uma seção fecha o painel.
- O comportamento de foco dos dois painéis fica num hook compartilhado, `useModalFocus`.

## Alternativas descartadas

- **Manter a linha com sete itens.** Nomes cortados ou fonte pequena demais para tocar com segurança.
- **Barra inferior com as seções principais e "Mais".** Exigiria escolher quais seções são principais; o painel mostra todas do mesmo jeito que no computador.
- **Rolagem horizontal das seções.** Esconde seções sem indicar que existem.

## Consequências

- Mudar de seção no celular leva dois toques em vez de um.
- Cabem novas seções sem mudar o layout do celular.
- O saldo total e o nome de quem entrou, que antes ficavam escondidos no celular, aparecem no menu.
