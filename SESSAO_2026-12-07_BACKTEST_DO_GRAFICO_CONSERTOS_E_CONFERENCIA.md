# Sessão 07/12/2026 (noite): Backtest do Gráfico

Registro da conversa, em ordem: o que o Cleber pediu, o que foi achado e o que foi feito.
Todos os commits abaixo foram feitos pelo Cleber e estão em `dev`.

## 1. "Não deixa salvar a estratégia" (direção)
- Aviso "Escolha a direção das operações" mesmo com "Ambos" marcado na tela de backtest.
- Causa: o construtor tinha um seletor próprio, que começava vazio. Agora recebe a escolha (`e66359929`).
- Depois, aviso do "Ambos" com condição em número fixo: passa a listar quais são e oferece salvar como Compra (`7321a0b17`).

## 2. "Backtest parado em 0 / 0 candles"
- O motor de cálculo não era o problema (1 ano de 1 minuto em menos de 1 s).
- Progresso, limite de espera e erro visível (`3654b7757`).
- No Chrome do Cleber, BTCUSD funcionou (1h: 2 operações, -0,41%; 1m: 79, 62% de acerto, -2,58%; capital 10.000).
  Imagens em `reports/backtest-lele/`. **Não valiam como resposta:** o pedido era SPX500, US$ 100, 1 minuto.
- Lista de 18 MB da Binance trocada por consulta de um símbolo.
- Erro "not having enough compute resources" (HTTP 546): histórico longo num pedido só. Passou a ser em partes,
  e o setup do usuário (ativo, capital, período, direção, tempo, estratégia) fica salvo no navegador (`947197016`).
- SPX500 1m, 1 mês, US$ 100, "Lele" (calculado fora da tela): US$ 94,55, 36 operações, 27,8% de acerto.
- "MetaAPI falhou após 3 tentativas": o download começava pelo período mais antigo, sem dados em 1 minuto.
  Agora vai do mais recente ao mais antigo, mostra andamento e resultado parcial e respeita "Horários de Operação" (`3f9d2aafd`).
- Limite de 3 s na consulta de sessão (`67f5d27c2`). Não confirmado que fosse causa de travamento.

## 3. Velocidade e painel de decisões (`2c7ef69e2`)
- Cache de candles no navegador (`candleCache.ts`) e 2 blocos por vez: cerca de 7 para 13 blocos por minuto.
- "Ver Decisões da IA" quebrava (`price` × `entryPrice`).
- Um ano em 1 minuto são mais de 180 blocos (uns 14 minutos).

## 4. "Resultado esquisito" (Couto 1: 1 operação em 1 ano)
- Regra salva: SMA12 cruza a 21 **e** SMA60 cruza a 21, no mesmo candle de 15m.
- Conferência independente (23.656 candles): 613 e 233 cruzamentos, só 2 juntos na compra, 1 no horário 09–18h,
  a mesma entrada da plataforma (US$ 7.512,67 em 18/06). A conta estava certa; faltava aviso.
- Regra "12 cruza a 21, com 21 acima da 60": 83 oportunidades de compra no mesmo período e horário.

## 5. Três correções finais (`97e780a91`)
- 30 minutos roda de verdade (antes virava 15).
- Campo "Warmup", sem efeito, removido.
- Resultado mostra quantas vezes cada condição aconteceu e avisa quando quase nunca coincidem.
- `npm run validate` e build passaram. **Não testado na tela.**

## 6. Estratégia "Couto 2"
Criada direto na tabela `strategies`, a pedido do Cleber: entrada SMA12 cruza acima da 21 e SMA21 acima da 60;
saída SMA12 cruza abaixo da 21; Ambos; stop 4%, alvo 3%; 15m. **Resultado ainda não visto.**

## Pendências
- Rodar a Couto 2 (SPX500, US$ 100) e conferir a tela nova de contagem.
- Apagar o temporário `_tmp_e2e.mts` na raiz (o teste completo com ele não chegou a rodar).
- Custo do backtest é estimativa, não o cobrado pela corretora.
- O construtor não edita estratégia já salva.
- Histórico armazenado no servidor, se a primeira execução precisar ser rápida.

## Erros meus na sessão
- Testei em BTCUSD com US$ 10.000 quando o setup era outro.
- Disse que o servidor não recebia pedidos: consultava o registro errado (`edge_logs`; o certo é `function_edge_logs`).
- Disse que a corretora não tinha 1 ano de SPX500: em 15 minutos tem. Em 1 minuto ficou sem confirmação.
