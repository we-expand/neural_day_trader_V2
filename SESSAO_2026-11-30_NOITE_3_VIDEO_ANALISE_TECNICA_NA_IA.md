# Sessão 30/11/2026 (noite, 3): vídeo de análise técnica ensinado à IA

Registro da conversa. Pedidos e respostas estão resumidos com os mesmos fatos; não é transcrição literal.

## 1. Pedido

> https://www.youtube.com/watch?v=7h5sh_74t84
> "Preciso que estude este vídeo e retire tudo que é importante para a Nossa AI. Explique a ela e tenha certeza que irá
> saber executar todo este conteudo deste vídeo."

Vídeo: "O guia mais completo de Análise Técnica do YouTube", canal BTG Trader, 48:54. Estudado pela legenda automática
em português e por 100 imagens dos slides (motor local, sem chave Gemini; configuração da ferramenta não foi salva).

Durante o trabalho a IA avisou o andamento: limpeza das legendas triplicadas e, depois, a falta de dados como o IFR.

## 2. Conteúdo do vídeo

- **Base:** análise técnica estuda o efeito (preço, volume), a fundamentalista a causa. Premissas: oferta e demanda,
  preço anda em tendências, padrões se repetem. Impulsos e correções. Prazos diferentes convivem.
- **Tendência:** topos e fundos ascendentes = alta; descendentes = baixa; senão lateral. Vale até sinal de reversão.
- **Suporte e resistência:** regiões, não pontos absolutos.
- **Dow:** o preço desconta tudo; acumulação, alta, distribuição, baixa; índices relacionados devem se confirmar. O autor
  ressalva que não se deve ignorar notícia e macro.
- **Elliott:** 5 ondas e 3 de correção; onda 2 não passa do início da 1; 3 nunca é a mais curta; 4 não entra na área da 1.
  Subjetivo.
- **Fibonacci:** retrações 38,2 / 50 / 61,8 / 76,4-78,6; até 38,2 tendência forte, 50 neutra, 61,8 fraca; expansão e
  projeção para alvos.
- **Figuras:** topo e fundo duplo (alvo = 73% da altura, no slide), retângulo, triângulos ascendente, descendente e
  simétrico, xícara com alça, ombro-cabeça-ombro e invertido. Acionam no rompimento.
- **Velas:** mais confiáveis em tempo gráfico longo; doji, harami, martelo, enforcado, estrela cadente, martelo
  invertido, engolfo, nuvem negra, linha perfurante.
- **Médias:** exponencial 21, aritméticas 50 e 200.
- **IFR 14:** acima de 80 sobrecomprado, abaixo de 30 sobrevendido; 50 neutro.
- **Risco:** taxa de acerto, ganho médio e perda média têm de fechar a conta; perder pouco, ganhar muito; no máximo 2%
  por operação (0,5% para profissional).

## 3. O que foi feito

- `llm-active-brain/METODO_OPERACIONAL.md`: nova **seção 11** (como ler cada item, o que fazer e roteiro antes de
  entrar). O motor relê o arquivo a cada ciclo.
- `llm-active-brain/src/lessonContext.ts`: IFR 14, médias 21/50/200, topos e fundos, profundidade da correção, figuras
  (topo/fundo duplo, OCO e invertido, retângulo, três triângulos) e velas que faltavam (enforcado, martelo invertido,
  nuvem negra, linha perfurante). Só velas fechadas.
- `llm-active-brain/src/atr.ts`: campos novos em `licoes` (`analise5m`, `analise15m`, `analise1H`, `medias1H`); histórico
  de 1H passou de 200 para 220 velas para a média de 200 existir.
- `llm-active-brain/scripts/test-lesson-context.ts`: casos novos.
- Tudo é **contexto**, sem trava nova. Regras anteriores (1H dá o lado; MACD perdendo força não entra) continuam
  valendo acima da seção 11.

## 4. Verificação

- Checagem de tipos e casos sintéticos passaram; leituras com velas reais em BTCUSD, NAS100 e XAUUSD.
- Prova de 10 casos feita ao modelo do motor (`nvidia/nemotron-3-ultra-550b-a55b`) com o método carregado: 10 de 10.
  Mostra compreensão das regras, não que vá segui-las sempre nem que vá lucrar.

## 5. Limites

- Ondas de Elliott e xícara com alça não são detectadas; a IA não deve justificar entrada com elas.
- A detecção de figuras é regra própria, testada em poucos casos. No teste, o 5m do BTC mostrou duas figuras de venda
  confirmadas: conferir no gráfico as primeiras que a IA usar.
- O vídeo pede risco máximo de 2%; o `.env` está em `MT5_MAX_RISK_PCT_PER_TRADE=0.03`. Não alterado.
- O vídeo não traz prova de vantagem; testes anteriores do projeto não acharam vantagem em indicadores clássicos.

## 6. Reinício do motor

> "Sim, reinicie"

- Reiniciado em 30/11 às 21:15 (horário local), conta DEMO (`MT5_LIVE_EXECUTION_ENABLED=false`), um único processo.
- Log anterior copiado para `llm-active-brain/logs/llm-brain.antes-video-btg-*.log`.
- Até as 21:16 consultava cotações sem erro de código. O log corta o resultado antes dos campos novos, então eles não
  foram vistos dentro do ciclo ao vivo.
- Duas compras de US2000 abertas, no negativo por pouco mais de US$3 somadas (segundo a IA no log); são anteriores ao
  limite de uma posição por ativo.
- Avisos: uma falha de amostragem de spread por tempo esgotado; depois, US2000 repetiu o mesmo preço 3 vezes (possível
  feed travado, observar).

## 7. Salvar a conversa

> "Salve toda essa conversa no arquivo.md."

Este arquivo.

## Pendências

- Commit (a cargo do Cleber), a partir de `llm-active-brain/`:

```bash
git add METODO_OPERACIONAL.md src/lessonContext.ts src/atr.ts scripts/test-lesson-context.ts ../SESSAO_2026-11-30_NOITE_3_VIDEO_ANALISE_TECNICA_NA_IA.md && git commit -m "llm-brain: licoes do video de analise tecnica (secao 11 + IFR, estrutura, figuras, velas)" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

- `src/nyOpenTrade.ts` tem mudança que não é desta sessão (carregada junto no reinício); fica fora desse commit.
- Conferir nos próximos ciclos se a IA cita os campos novos e se as figuras batem com o gráfico.
