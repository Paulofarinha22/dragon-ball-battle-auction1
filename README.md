# Dragon Ball: Battle Auction — versão 14.0.0

Jogo multiplayer de leilão e troca de personagens para navegador. O catálogo unificado combina personagens válidos de Dragon Ball Z, filmes, GT e Super. Cada jogador disputa cinco personagens no leilão, completa vagas restantes por sorteio, negocia no mercado por até cinco minutos e participa de auto-batalhas estratégicas 5 contra 5. A versão 13 mantém salas públicas, reconexão por sessão, bots de treinamento, chat, ferramentas de anfitrião, liga e duelo 1×1.

## Requisitos

- Node.js 18 ou superior (Node 20/22 LTS recomendado)
- npm
- Conexão com a internet para consultar o catálogo completo e carregar os retratos externos

## Instalação no Windows 10/11

1. Extraia o ZIP.
2. Abra a pasta extraída no Visual Studio Code.
3. No menu **Terminal**, escolha **Novo Terminal**.
4. No PowerShell, instale as dependências:

   ```powershell
   npm.cmd install
   ```

5. Inicie o servidor:

   ```powershell
   npm.cmd start
   ```

6. Abra `http://localhost:3000` no navegador.

> Se o PowerShell bloquear `npm.ps1`, use `npm.cmd` nos comandos acima.

## Modos e catálogo

A sala é criada em um dos três modos:

- **Dragon Ball Z Clássico:** personagens de Z e dos filmes da fase Z, incluindo a versão clássica de Broly.
- **Dragon Ball GT:** personagens e formas próprias de GT, como Super Saiyajin 4, Baby, Super 17, Majuub e os Dragões Malignos.
- **Dragon Ball Super:** deuses, torneios universais, Zamasu, Broly de Super, Super Hero e transformações como God, Blue, Instinto Superior, Orange e Beast.

A revisão do catálogo usa regras explícitas para personagens-base, formas exclusivas e variantes de continuidade. Personagens recorrentes podem aparecer em mais de um modo quando fazem parte dessas sagas. Formas exclusivas não herdam automaticamente todos os modos do personagem-base: por exemplo, **Piccolo Orange e Gohan Beast ficam somente em Super; Super Saiyajin 4 fica somente em GT; God/Blue e Instinto Superior ficam somente em Super**. A versão clássica e a versão de Super de Broly também são separadas. Conteúdo exclusivo de DAIMA e arcos do mangá ainda não adaptados para o anime é filtrado.

O servidor tenta obter personagens e transformações da Dragon Ball API e complementa os dados com o elenco local curado de 136 entradas. Assim, personagens e formas ausentes da API continuam disponíveis; se a API não responder, o catálogo local mantém o jogo funcionando. A contagem exibida na sala depende das entradas válidas para o modo escolhido. Imagens são carregadas de endereços externos; quando não há retrato disponível, a interface usa iniciais do personagem.

## Leilão

- Cada jogador começa com 100 créditos e pode ter até cinco personagens. O leilão oferece um catálogo fixo de 24 personagens no duelo 1×1 e 52 personagens na liga (três ou mais participantes). Os personagens são selecionados aleatoriamente do catálogo unificado, sem repetição dentro da mesma sala.
- Os lances podem aumentar 1, 5 ou 10 créditos.
- Depois de dar um lance, o jogador precisa aguardar outro participante dar um lance antes de cobrir novamente.
- O primeiro lance de cada personagem começa em 1 crédito.
- Os passes são ilimitados. Um personagem só é pulado quando todos os jogadores elegíveis conectados concordam.
- Ao terminar o catálogo, personagens não arrematados ou pulados são distribuídos aleatoriamente para completar as equipes.
- Depois do leilão, cada jogador escolhe uma estratégia e pode trocar manualmente os papéis dos cinco integrantes.

## Auto-batalha estratégica 5 × 5

O combate não depende mais de esferas que se chocam. Cada lutador tem retrato, HP individual, papel tático, técnica característica e uma característica de combate. A luta é calculada no servidor e reproduzida igualmente para todos os participantes.

- **Iniciativa:** velocidade determina a ordem de ação em cada rodada.
- **Ataque:** golpes usam força, técnica e energia; defesa reduz o dano recebido.
- **Críticos:** ataques podem causar dano ampliado.
- **Esquivas:** velocidade, papel de movimentação e Instinto Superior aumentam a chance de evitar golpes.
- **Suporte:** o papel Recuperação de Ki cura aliados feridos.
- **Ataque de energia:** pode atingir um segundo adversário com dano secundário.
- **Características individuais:** Saiyajins ganham força quando estão enfraquecidos; Namekuseijins e Majins regeneram parte do HP; Androides têm bônus de consistência; Cell se adapta; formas especiais recebem efeitos próprios.
- **Sinergias:** combinações como Goku + Vegeta, Gohan + Piccolo, Androides 17 + 18, dois ou mais Saiyajins, Androides ou Namekuseijins concedem bônus coletivos.
- **Estratégias:** Equilibrada, Ofensiva, Defensiva e Tudo ou nada alteram atributos e comportamento.
- **Resultado:** nocautes e proporção de HP restante definem o vencedor. Em caso de diferença mínima, o confronto pode terminar empatado.

O combate continua até todos os personagens de uma equipe chegarem a 0 HP, com desgaste progressivo para evitar impasses. A velocidade padrão é 2×, mas cada jogador pode alternar para 1×. Em salas com mais de dois jogadores, os confrontos independentes de cada rodada acontecem simultaneamente: cada participante acompanha apenas a própria luta, e a rodada seguinte só começa quando todos os duelos terminam. A liga tem até cinco rodadas classificatórias e termina com uma final entre os dois primeiros: vitória vale 3 pontos, empate 1 e derrota 0.

## Tema e dispositivos

A interface mantém o tema claro, com texto principal escuro, textos secundários mais contrastados, cartões brancos e acentos azuis, vermelhos e âmbar. A arena, a lista de ações, os botões de velocidade e as barras de HP se reorganizam para desktop, tablet e celular.

## Testes

Com Node.js 18 ou superior, rode:

```powershell
npm.cmd test
```

A suíte automatizada verifica a separação de modos e transformações, as versões de Broly, a escolha do capitão, imagens de contingência, invariantes da simulação 5 × 5, calendário da liga, reconexão de sessão, chat protegido, atividade AFK, transferência de anfitrião e transição de vitória. A suíte usa o test runner nativo do Node.js e não precisa abrir o servidor.

## Publicação no Render

O serviço Render deve continuar com:

- Build command: `npm install`
- Start command: `npm start`

O Render só recebe a versão nova depois que os arquivos forem enviados ao repositório GitHub conectado ao serviço e o deploy terminar. Este ZIP não altera automaticamente o site publicado.

## Limitações conhecidas

- As salas e os créditos existem apenas enquanto o servidor está ativo; ainda não há banco de dados nem contas persistentes.
- O catálogo completo e os retratos dependem de uma API de terceiros e de conexão externa.
- Os resultados são simulados no servidor antes da reprodução visual, garantindo que os participantes vejam o mesmo combate. Os movimentos são apresentados como sequência de eventos, não como física em tempo real.
- A escala de atributos é uma proposta interna de balanceamento e não um ranking oficial de poder da franquia.
- O projeto é fan-made e não oficial. Dragon Ball, personagens, nomes e imagens pertencem aos respectivos titulares de direitos.

## Arquivos úteis

- `BALANCE_GUIDE.md`: atributos, fórmulas de HP/dano, papéis e sinergias.
- `ROSTER_AUDIT.md`: critérios para classificar os personagens nos três modos.
- `tests/game.test.js`: testes automatizados das regras de jogo.


## Versão 9.0

- Preparação tática agora exige que cada jogador escolha um capitão entre os cinco integrantes da equipe.
- O capitão recebe 8% de HP adicional e fornece bônus de 4% de ataque e defesa enquanto permanecer ativo.
- O combate continua até que todos os personagens de uma equipe estejam com 0 HP; empates só são possíveis se as duas equipes forem eliminadas simultaneamente.
- A partir da oitava rodada, o desgaste progressivo da arena evita partidas intermináveis com regeneração/esquiva.
- A reprodução padrão foi desacelerada para 900 ms por ação; 2× reproduz em 450 ms por ação.
- Personagens sem retrato próprio herdam a imagem da forma-base quando possível; caso contrário, recebem um retrato SVG temático para nunca aparecerem sem imagem. Imagens remotas quebradas usam o mesmo fallback.
- O anfitrião só consegue iniciar após todos escolherem estratégia e capitão.


## Ajustes V9.1
- Escolha do capitão destacada como primeira etapa obrigatória da preparação.
- Ritmo padrão da batalha ajustado para 900 ms por ação (2×: 450 ms), com transição mais longa das barras de HP.
- Extração de URLs de retrato ampliada para diferentes formatos de resposta da API e manutenção de avatar de contingência para imagens indisponíveis.


## Versão 10.0 — campeonato de liga com final

- Salas com 3 ou mais participantes disputam até cinco rodadas classificatórias, em calendário circular sem repetir adversários.
- Vitória vale 3 pontos; empate vale 1; derrota vale 0. A tabela mostra jogos, vitórias, empates, derrotas e pontos.
- Os dois primeiros colocados após a liga avançam para uma partida final. O vencedor da final é o campeão; em empate, prevalece a melhor campanha da liga.
- Com 3 a 6 jogadores, todos se enfrentam em turno único. Com 7 a 10, o calendário é limitado às cinco primeiras rodadas para manter o campeonato curto e sem confrontos repetidos.
- Em rodadas com número ímpar de participantes, há uma folga rotativa sem pontuação automática.
- Desempates na liga: pontos totais, pontos por jogo (quando há folgas), vitórias, saldo de eliminações e força média do elenco.
- A partida 1×1 continua em duelo direto, sem fase de liga ou final adicional.


## Versão 10.2
- A transição entre confrontos consecutivos da liga foi ajustada para 250 ms após o encerramento do duelo.
- A sala avança assim que todos os navegadores terminam a animação; se um navegador ficar atrasado, há uma tolerância curta de 2,2 s após o primeiro jogador concluir, evitando esperas longas.
- O watchdog foi reduzido para encerrar animações travadas com uma margem de segurança de 5 s após a duração prevista.
- A velocidade dos golpes e a descida gradual do HP foram preservadas.


## Versão 11.0

- Salas públicas no menu, com atualização da lista e entrada direta por botão.
- Salas privadas opcionais, usando código de convite.
- Reconexão por sessão: atualizar a aba recupera a sala e o jogador durante a vida do processo do servidor.
- Vaga desconectada reservada por até cinco minutos, permitindo recarregar a página ou recuperar conexão.
- Botão para voltar ao menu durante a organização da sala.
- Adição de adversários IA pelo anfitrião para treino; bots participam do leilão, montam equipe e escolhem capitão/estratégia.
- Chat da sala com limite de 240 caracteres e renderização protegida contra HTML.
- Ferramentas do anfitrião: transferir liderança e remover participantes durante a organização.
- Passes ilimitados no leilão; pular personagem continua exigindo votação unânime dos jogadores elegíveis.
- Retrato de contingência sempre visível enquanto imagens remotas carregam; ao falhar, tenta imagem alternativa gerada pelo catálogo. A imagem do mesmo personagem não é recarregada a cada atualização de lance.
- Heartbeat de presença e indicação de jogador possivelmente inativo; a V11 sinaliza inatividade, mas não expulsa automaticamente o jogador.
- Aviso visual durante a restauração da sala após atualizar ou reconectar a aba.

### Persistência e limites

A sessão do navegador fica identificada por token local e a sala é recuperada após atualização da aba enquanto o processo Node.js permanece ativo. As salas e os dados da partida ainda ficam em memória; reinicializações, suspensão/redeploy do serviço ou reinício do Render apagam salas em andamento. Persistência real entre reinicializações exigirá banco de dados.


## V11.0.1 — Correção de retratos

- Corrigido o vínculo de imagem do Dr. Gero: a API o identifica como Android 20.
- Acrescentados aliases para nomes alternativos comuns (Bills/Beerus, Ginyu/Capitão Ginyu, Hercule/Mr. Satan e Muten Roshi/Mestre Kame).
- Os aliases são usados apenas para identificar a mesma personagem e herdar seu retrato; a separação dos modos e das formas continua preservada.


## Versão 11.1.0 — estabilidade e apresentação dos confrontos

- A tela de vitória mostra vencedor, placar e etapa do campeonato por cerca de 2,4 segundos antes do próximo confronto.
- A transição é controlada pelo servidor, mantendo os participantes sincronizados.
- Heartbeat de conexão e interação humana são contados separadamente para que a sinalização AFK funcione corretamente.
- O anfitrião desconectado cede temporariamente a liderança após 8 segundos; ao retornar, recupera a liderança somente se não tiver ocorrido transferência manual.
- Os testes de chat verificam o texto armazenado e o escape na interface, sem asserções tautológicas.
- GitHub Actions executa a suíte com Node.js 20 em pushes e pull requests.


## Versão 12.0.0 — universo completo e mercado de trocas

- Removida a escolha de modos nas salas: o leilão usa um único catálogo com personagens válidos de Z, filmes, GT e Super. A classificação interna ainda evita misturar formas de continuidades diferentes.
- O leilão apresenta exatamente cinco personagens por participante.
- Personagens sem comprador ou pulados são reunidos e distribuídos aleatoriamente para preencher todas as vagas restantes.
- Após o leilão, abre um mercado com duração máxima de cinco minutos.
- Propostas de troca são individuais e 1 por 1; o destinatário pode aceitar ou recusar, e o remetente pode cancelar.
- Personagens envolvidos em propostas pendentes ficam reservados para impedir negociações duplicadas.
- Capitão, estratégia e formação são definidos durante o mercado. Cada pessoa marca PRONTO quando termina; a partida começa quando todos confirmam ou o tempo acaba.
- Antes de cada confronto, um cartão central desfocado anuncia os dois participantes. A comemoração do resultado usa o mesmo cartão.
