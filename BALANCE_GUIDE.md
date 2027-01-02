# Guia de balanceamento — Dragon Ball: Battle Auction 12.0.0

## Objetivo

O equilíbrio é voltado a um jogo de leilão e composição de equipes, não a uma escala oficial de poder. Um personagem muito forte individualmente deve ser valioso, mas uma equipe com defesa, suporte e sinergia precisa ter caminhos reais para vencer.

## Atributos

Cada lutador possui cinco atributos internos, normalmente entre 25 e 99:

| Atributo | Efeito principal |
|---|---|
| Força | Dano de ataques físicos e impacto geral |
| Velocidade | Ordem de iniciativa e chance de esquiva |
| Técnica | Precisão, execução e chance de crítico |
| Defesa | HP máximo e redução do dano recebido |
| Energia | Técnicas de Ki, dano de energia e cura de suporte |

A Dragon Ball API é utilizada como catálogo, não como uma fonte de uma escala de poder uniforme. Os campos `ki` e `maxKi` são pistas auxiliares e não substituem a classificação interna por personagem e forma.

## HP, dano e combate

Os atributos são ajustados conforme o papel e a estratégia escolhidos. O HP máximo utiliza a fórmula interna:

`HP = 1500 + Defesa × 8 + Velocidade × 2 + Força × 1,5 + Técnica × 1,5 + Energia × 1,5`.

O dano de um ataque parte de:

`Dano bruto = 72 + Força do atacante × 2,55 + Técnica × 1,5 + Energia`.

A defesa do alvo reduz o dano, com modificadores adicionais para classes, estratégia, sinergias, características e golpes críticos. O bônus de dano da sinergia funciona como acréscimo percentual ao multiplicador (1 + bônus), não como fator isolado. Um crítico multiplica o dano final por 1,48. A chance de crítico depende principalmente da Técnica, do papel Ataque e da estratégia escolhida, com limites internos para evitar extremos.

A simulação continua até uma equipe ficar sem sobreviventes, com limite técnico de 45 rodadas. O desgaste progressivo da arena começa na oitava rodada para impedir impasses de regeneração e esquiva; em uma situação excepcional que alcance o limite, um golpe decisivo elimina a equipe com menor HP coletivo. Empate ocorre apenas quando as duas equipes são eliminadas simultaneamente. A velocidade define a ordem de ação entre os personagens vivos; um lutador nocauteado perde as ações seguintes. A seleção de alvo tende a pressionar adversários já feridos; as estratégias Ofensiva e Tudo ou nada dão ainda mais prioridade a esses alvos para tentar finalizar nocautes.

## Papéis táticos

A equipe pode usar uma vez cada papel. A distribuição automática maximiza a combinação entre atributos e função, e o jogador pode trocar as posições antes de iniciar:

- **Defesa:** recebe um reforço de Defesa e reduz a exposição a dano.
- **Ataque:** recebe reforço de Força e Técnica, com chance maior de crítico.
- **Movimentação:** recebe reforço de Velocidade e maior chance de esquiva.
- **Ataque de energia:** aumenta Energia e Técnica; os golpes podem atingir um segundo alvo com 34% do dano principal.
- **Recuperação de Ki:** aumenta Energia, Defesa e Técnica; quando um aliado está ferido, usa a ação para restaurar uma parte do HP.
- **Curandeiro (Dende):** prioriza o aliado mais ferido e recupera uma parcela maior de HP, mesmo quando não ocupa o papel Recuperação de Ki.

A composição de papéis é importante: trocar um personagem de posição pode mudar bastante o ritmo do combate, mesmo sem alterar o elenco.

## Estratégias

| Estratégia | Perfil |
|---|---|
| Equilibrada | Sem grande penalidade; distribui atributos e atua com consistência |
| Ofensiva | Aumenta Força e Energia, favorece pressão sobre alvos feridos e reduz um pouco a Defesa |
| Defensiva | Aumenta bastante Defesa e Velocidade, com pequena redução da pressão ofensiva |
| Tudo ou nada | Eleva dano e chance de crítico, mas reduz Defesa e aumenta o risco de sofrer nocautes |

As estratégias não garantem vitória: o elenco, os papéis, a ordem de iniciativa, os alvos, as esquivas e os críticos ainda influenciam o resultado.

## Características de personagens

As características adicionam identidade ao elenco, sem transformar cada personagem em uma exceção impossível de equilibrar:

- **Saiyajin:** recebe 13% de bônus ofensivo quando o HP cai abaixo de 42%.
- **Namekuseijin e Majin:** recuperam aproximadamente 1,8% do HP máximo após atacar.
- **Androide:** recebe um bônus ofensivo leve e não depende de uma mecânica de energia para atacar.
- **Instinto Superior:** amplia a chance de esquiva.
- **Piccolo Orange:** recebe a característica Guardião, que aumenta a mitigação de dano.
- **Gohan Beast:** recebe a característica Potencial, com bônus ofensivo.
- **Cell:** adapta-se durante a luta, com regeneração discreta de aproximadamente 2,5% do HP máximo.
- **Hit:** possui maior chance de crítico e multiplicador crítico especial.
- **Whis/Vados/Grande Sacerdote:** recebem bônus moderado de dano e esquiva por sua característica angelical.
- **Bills/Champa:** recebem bônus ofensivo de destruidor.
- **Gogeta/Vegetto/Kefla:** recebem bônus ofensivo de fusão.
- **Dende:** possui a característica Curandeiro e cura mais que o papel de suporte comum.

## Sinergias de equipe

As sinergias são bônus coletivos pequenos, pensados para premiar a montagem do time:

- Dois ou mais Saiyajins: Orgulho Saiyajin — reforço de dano.
- Dois ou mais Androides: Esquadrão Androide — reforços de dano e defesa.
- Dois ou mais Namekuseijins: União Namekuseijin — reforço de defesa.
- Goku + Vegeta: Rivalidade Saiyajin — reforço de dano.
- Gohan + Piccolo: Mestre e Discípulo — reforço de defesa.
- Androides 17 + 18: Irmãos Androides — reforço de dano.
- Goten + Trunks: Dupla Imbatível — reforço de dano.

Sinergias podem coexistir; elas não substituem a avaliação dos cinco papéis.

## Classificação interna das formas

A escala-base distingue personagem de transformação. Como referência de balanceamento, a faixa de personagem-base fica aproximadamente entre 31 e 99, enquanto formas adicionam bônus definidos por categorias. Níveis de personagens de séries e filmes diferentes não são tratados como comparação canônica absoluta.

O sistema reconhece SSJ, SSJ2, SSJ3, SSJ4, God, Blue, Rosé, Golden, Orange, Beast, Ultimate, Kaioken e Instinto Superior. Ultra Ego e outros conteúdos que ainda não fazem parte dos três animes desta seleção são filtrados.

## Modos de sala e separação de continuidade

- **DBZ Clássico:** personagens e variantes de Dragon Ball Z e filmes da fase Z; inclui o Broly clássico.
- **GT:** personagens e variantes exclusivas de GT, incluindo Super Saiyajin 4, Baby, Super 17, Majuub e Dragões Malignos.
- **Super:** personagens e variantes exclusivas de Super, incluindo God, Blue, Rosé, Instinto Superior, Orange Piccolo, Gohan Beast, Broly de Super e Super Hero.

Personagens-base recorrentes podem estar em mais de um modo; formas exclusivas não herdam todos os modos do personagem-base. Conteúdo exclusivo de DAIMA e arcos do mangá ainda não adaptados para o anime fica fora desses três elencos. Os testes automatizados protegem especialmente a separação de Piccolo Orange, Gohan Beast, Super Saiyajin 4, Super 17 e das duas versões de Broly.


## Versão 9.0 — capitão e eliminação total

A escolha de capitão é a primeira decisão da preparação tática, antes da estratégia e da formação. O capitão recebe +8% de HP máximo e concede +4% de dano ofensivo e mitigação defensiva ao esquadrão enquanto estiver vivo. Quando cai, a aura deixa de ser aplicada aos ataques subsequentes.

O combate não termina mais por limite de rodadas nem por comparação do HP restante. A simulação continua até uma equipe ficar sem sobreviventes. Para evitar impasses de regeneração/esquiva, a arena aplica desgaste progressivo no fim das rodadas a partir da oitava. A apresentação reproduz uma ação por vez em 900 ms (1×) ou 450 ms (2×).


## Ajustes V9.1
- Escolha do capitão destacada como primeira etapa obrigatória da preparação.
- Ritmo padrão da batalha ajustado para 900 ms por ação (2×: 450 ms), com transição mais longa das barras de HP.
- Extração de URLs de retrato ampliada para diferentes formatos de resposta da API e manutenção de avatar de contingência para imagens indisponíveis.


## V12 — leilão único e mercado

A sala não solicita mais uma continuidade específica. O catálogo combina personagens e formas válidos de Dragon Ball Z, filmes, GT e Super, mantendo a classificação técnica de cada personagem para não misturar versões incompatíveis. O leilão oferece exatamente cinco personagens por participante. Os itens sem comprador e os pulados são distribuídos aleatoriamente no fim para completar as equipes.

Depois do leilão, os jogadores têm até cinco minutos para enviar propostas individuais de troca 1 por 1. O destinatário aceita ou recusa; o remetente pode cancelar. Personagens com propostas pendentes ficam reservados para evitar que o mesmo lutador participe de duas negociações simultâneas. Capitão, estratégia e formação também são definidos nessa fase. Ao marcar PRONTO, o jogador encerra suas negociações; quando todos estiverem prontos ou o limite de tempo terminar, as partidas começam automaticamente.
