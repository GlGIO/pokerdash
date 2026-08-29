# Pokerzinho — Sistema de Design

> Direção visual inspirada em **Balatro** (LocalThunk, 2024): mesa de feltro,
> tipografia pixel, cores saturadas, painéis "adesivo" com borda grossa e sombra
> dura, números gigantes e um tanto de _juice_. A ideia é tratar o grupo de poker
> caseiro com a energia de um fliperama de baralho — sem virar cassino.

## Referências

- Paleta dos Jokers do Balatro — `#fd5f55 · #fda200 · #009cfd · #4f6367 · #ffffff`
  ([color-hex](https://www.color-hex.com/color-palette/1062361), [Lospec](https://lospec.com/palette-list/balatro-jokers-palette))
- Fonte **m6x11 / m6x11plus** de Daniel Linssen — pixel, livre com atribuição; o
  `plus` cobre os acentos do português
  ([Fonts in Use](https://fontsinuse.com/uses/65816/balatro-computer-game), [anúncio do LocalThunk](https://x.com/LocalThunk/status/1739882509826248882))
- Shader do fundo de feltro (referência de cor/vinheta) — [Godot Shaders](https://godotshaders.com/shader/balatro-background-shader/)
- Banco de UI do jogo — [Game UI Database](https://gameuidatabase.com/gameData.php?id=1935)

## Princípios

1. **A mesa é o palco.** Fundo de feltro verde com vinheta radial. Todo o conteúdo
   vive sobre ela, em cartas e painéis.
2. **Tudo é adesivo.** Painéis e cartas têm contorno grosso e **sombra dura**
   (offset, sem blur) — parecem coláveis. Cartas podem ter uma leve rotação.
3. **Número é personagem.** Cifras e contagens são grandes, em pixel, e coloridas
   pelo papel que cumprem (dinheiro = dourado, chips = azul, mult = vermelho).
4. **Juice com parcimônia.** Bounce/hover que dá tato, mas `prefers-reduced-motion`
   sempre respeitado. Legibilidade dos dados nunca é sacrificada pelo efeito.

## Cor (tokens)

Fundo de mesa e painéis são escuros; o acento vem das quatro cores do baralho.

| Papel | Token | Hex (claro/mesa) |
|---|---|---|
| Feltro (fundo) | `--felt` / `--felt-deep` | `#2f7d5b` / `#14442f` |
| Painel escuro | `--panel` | `#1b2a2a` |
| Carta (creme) | `--card` | `#f7f0dd` |
| Tinta na carta | `--ink` | `#20201d` |
| Vermelho ♥♦ / _mult_ | `--red` | `#fe5f55` |
| Azul ♠♣ / _chips_ | `--blue` | `#009cfd` |
| Dourado / dinheiro | `--gold` | `#ffc93c` |
| Laranja / destaque | `--orange` | `#fda200` |
| Contorno | `--line` | `#0e2a1f` |
| Sombra dura | `--shadow` | `rgba(6,26,18,.55)` |

Regras: **dinheiro é sempre dourado**; **♥♦ vermelho, ♠♣ azul** (baralho de duas
cores do Balatro); vermelho e azul nunca trocam de papel. Texto em cartas usa a
tinta escura; texto sobre painel/mesa usa creme/branco.

## Tipografia

- **Pixel display** — `Pixelify Sans` (equivalente ao m6x11; trocar por
  `m6x11plus` auto-hospedado quando quiser o traço autêntico, com atribuição).
  Usada em título, números grandes, rótulos, botões.
- **Corpo/leitura** — `Hanken Grotesk`. Textos longos, notas e descrições, onde a
  pixel cansaria.
- **Números** — `m8x11` (bitmap monoespaçada de mantacid, inspirada no m6x11;
  livre com atribuição, [github.com/mantacid/m8x11](https://github.com/mantacid/m8x11),
  auto-hospedada em `public/fonts/`). Os dígitos da Pixelify Sans são ambíguos
  (5≈S, 0≈O); a m8x11 tem dígitos limpos e monoespaçados que alinham as cifras.
  Aplicada via classe `.fig`.

Escala grande e com peso. Título em caixa e bem espaçado; nada de sutileza — é
fliperama.

## Componentes

- **Carta / painel**: `border: 3px var(--line)`, `border-radius: 14px`, sombra dura
  `6px 6px 0 var(--shadow)`. Cartas-destaque (campeão) podem girar `-1.5deg`.
- **Botão (filtro de temporada)**: chunky, cor sólida saturada, borda + sombra dura,
  `translate` no `:active` (afunda o adesivo). Ativo = azul; hover levanta.
- **Placar**: cada jogador é uma linha-carta; medalhas viram **fichas** (pip vermelho
  = título, azul = vice, contorno = 3º); faturamento é uma **barra dourada**.
- **Gráfico das boladas**: barras chunky (topo arredondado, borda + sombra), pote
  estimado com hachura; hover mostra tooltip. Série única → sem legenda.
- **Chip de filtro**: pílula vermelha com “✕” pra limpar o recorte por jogador.

## Movimento

- Entrada: cartas sobem com leve _overshoot_ (bounce).
- Hover: painel/carta levanta 2px e a sombra cresce; barras dão um squash sutil.
- `@media (prefers-reduced-motion: reduce)`: tudo estático.

## Acessibilidade

- Identidade nunca só por cor: medalhas têm forma (cheia/contorno) além de cor;
  gráfico tem tooltip e rótulo direto no pico.
- Contraste: texto creme/branco sobre feltro e painel escuros; tinta escura sobre
  carta creme. Foco visível em tudo que é interativo.
