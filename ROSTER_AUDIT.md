# Revisão de elenco — versão 12.0.0

## Critério de inclusão

A classificação combina personagem-base, nome da forma e identificador da variante. Personagens recorrentes podem participar de mais de um elenco; uma forma ou identidade exclusiva recebe um único modo. Se a origem não puder ser identificada com confiança, a entrada não é jogada automaticamente no modo Clássico: ela é omitida até ser classificada.

## Regras verificadas

| Personagem ou variante | Modo(s) |
|---|---|
| Goku, Vegeta, Gohan e Piccolo em forma base | Clássico, GT e Super |
| Pan em versão GT identificada | Somente GT; a Pan-base da API pode aparecer em GT e Super |
| Piccolo Orange | Somente Super |
| Gohan Beast | Somente Super |
| Goku/Vegeta Super Saiyajin 4 | Somente GT |
| Gogeta Super Saiyajin 4 | Somente GT |
| God, Blue, Rosé, Golden Freeza e Instinto Superior | Somente Super |
| Baby Vegeta, Majuub, Super 17 e Dragões Malignos | Somente GT |
| Zamasu, Hit, Jiren, Bills, Whis, Gamma 1/2 e Cell Max | Somente Super |
| Broly clássico / Legendary Super Saiyan | Clássico |
| Broly de Super / Full Power | Super |
| Vegeta Majin | Clássico |
| Moro, Granolah, Ultra Ego e conteúdo exclusivo de DAIMA | Fora dos três modos |

## Elenco de contingência

O catálogo offline foi ampliado para incluir guerreiros secundários, vilões de filmes, personagens dos torneios universais e os principais inimigos de GT. O objetivo é manter diversidade de leilão quando a API não responder. Em 31/12/2026, o conjunto local contém 136 entradas antes da filtragem por modo: 66 opções no Clássico, 50 em GT e 75 em Super. Os totais por modo se sobrepõem porque versões-base recorrentes podem participar de mais de uma continuidade; transformações específicas permanecem no modo de origem.

## Observação importante

A Dragon Ball API é um projeto comunitário e seus dados podem apresentar grafias, vínculos de transformações ou rótulos diferentes. O catálogo local é mesclado ao retorno da API e duplicatas são removidas por personagem, forma e modo, preservando versões de continuidades diferentes. A classificação de Broly usa a relação com o personagem-base quando disponível; sem indicação clara de Full Power, a entrada não é presumida como a versão de Super. As regras do jogo priorizam os nomes e formas reconhecidos, mas novos registros ainda podem exigir uma regra específica. Os testes em `tests/game.test.js` impedem regressões nos casos já identificados, inclusive a entrada de Piccolo Orange no modo Clássico.


## V9 — continuidade e retratos

A classificação de modos da V8 foi preservada. A resolução de imagens foi reforçada: formas sem retrato específico herdam a imagem da personagem-base quando existe correspondência segura no mesmo modo; quando não existe, recebem um retrato SVG temático de contingência. Uma imagem remota que falhe no navegador também troca para o retrato de contingência.


## Ajustes V9.1
- Escolha do capitão destacada como primeira etapa obrigatória da preparação.
- Ritmo padrão da batalha ajustado para 900 ms por ação (2×: 450 ms), com transição mais longa das barras de HP.
- Extração de URLs de retrato ampliada para diferentes formatos de resposta da API e manutenção de avatar de contingência para imagens indisponíveis.


## Verificação V12.0.0

Os modos deixam de ser uma escolha de sala, mas as classificações internas continuam separando formas exclusivas de cada continuidade. O leilão usa as entradas elegíveis de todos os três grupos sem incluir conteúdo que permaneça fora dos animes considerados.
