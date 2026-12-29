# CO_CHECKLIST — Serviços (antes "Checklist VLAN")

O app se chama **Serviços** desde a v1.2.0 (HUB, título, manifest, aviso do sino, imagem de compartilhar). Repositório, `app:"co-checklist"`, chave `checklist` do HUB, caches (`co-checklist-v*`) e ids seguem os nomes antigos: mudar quebra o acesso e os avisos de todo mundo.

App web instalável no celular (PWA) com os KPIs do Checklist VLAN, do Magic e da Manobra de hoje, em seis áreas trocadas no topo: **Agora** (fila, em execução,
aguardando e hoje por frente, rede do Magic), **Acertos** (acertos e erros por frente em blocos de 15 min nas últimas 24 h e o
acompanhamento do dia), **Saúde** (conexões dos bancos 162 e 242; CPU, memória, tempo ligada, carga e discos da máquina da API) e
**Eventos** (alertas abertos e histórico de 7 dias), **Magic** (VLAN, PSA e TV de hoje e o comparativo com D-7, D-14 e D-21; blocos `magic_*` do `dados.json`, vindos do coletor da 162) e **Manobra** (o dia de hoje por frente: humano, robô e total; bloco `manobra_hoje`, que o MAPI lê no .242 ao publicar; as contas de soma e NS estão em `servicos.js`; desde a 1.6.0 o card traz a **tabela do robô por dia**, (o % de êxito e o detalhe por motivo já estão calculados em `S.robo`, mas **ficam fora da tela** por decisão da gestão até definirem a apresentação) (consulta da gestão: robô = matrícula RB; filtro de 7, 14 ou 30 dias, padrão 7) e os quadros de hoje: campo `robo` do `manobra_hoje`, conta em `S.robo`). Tem atualização automática com contador (30 s, 1, 2, 5 min ou manual; padrão 1 min,
escolha guardada no aparelho), **sino** (aviso no celular quando algo sai do normal e quando volta) e **compartilhar** uma imagem
(WhatsApp, Teams) da tela ou do resumo completo.
Publicado pelo GitHub Pages em <https://wro1984.github.io/CO_CHECKLIST/> a partir da branch `main`. **Todo push na `main` vai
para o ar em cerca de 1 minuto**, para todos os usuários.

**Topo padrão dos apps** (igual no Problemas Sistêmicos, no Nível de Serviço, na URA e no COE): botão de voltar ao HUB (ícone de
grade, `#btHub`) à esquerda, botões do app à direita. No desktop o topo fica na coluna de 760 px do conteúdo.

## Como funciona

```
Linux 162 (coletor, cron) ──► PostgreSQL .242 ──► MAPI (checklist_app.py) ──► Worker da Cloudflare ──► este app
 consultas só leitura        tb_kpi_snapshot      valida e cifra pelo HUB     dados.json CIFRADO      login do HUB
```

- O app e o Worker são **públicos**. Os números só existem lá **cifrados**, no `dados.json`.
- Quem coleta é o `agente_kpi.py` na Linux 162 (repositório `wro1984/mapi5`, pasta `agente_linux/`); quem valida e publica é o MAPI,
  quando há snapshot novo (a cada 5 min por padrão; a programação é editada em Comunicação → Checklist · App).
- O endereço do `dados.json` fica em `config.js` (`https://ura-atendimento-dados.wro-1984.workers.dev/checklist/`). É o mesmo Worker
  "dados dos apps" do URA Atendimento, com a pasta `checklist` liberada na variável `APPS` dele. **Trocou o endereço?** Mude também o
  `connect-src` da CSP no `index.html` (o teste confere) e o `CHECKLIST_APP_CF_URL` do MAPI.
- **Não há chave própria**: o app abre com a credencial que o HUB dos apps (<https://wro1984.github.io/>) guardou no IndexedDB
  `co-hub-acesso` deste endereço. Quem vê o app é definido no perfil do HUB (app `checklist`).
- **Alertas:** quem avalia as regras (CPU, memória, disco, conexões dos bancos, reinício da máquina, coletor) é o MAPI (`checklist_alertas.py`);
  o app só mostra os `eventos` que vêm no `dados.json` (7 dias) e entrega o sino. Sem `eventos` no pacote (alertas desligados no MAPI), a aba
  Eventos avisa que ainda não estão ligados.
- O MAPI manda também a `programacao` do coletor e o `limite_atraso_s`: com eles o app diz "dados atrasados", "fora do horário" ou
  "coleta desligada". **O app não recalcula nenhum KPI.**

## Regras que não podem ser quebradas

1. **Nunca commitar dados abertos nem segredos** (números reais, prints, JSON decifrado, chaves, tokens). O histórico do git é
   público. Para testar, use `tests/fixtures/pacote.json` (dados inventados, gerado com as funções do MAPI). Também não ponha aqui
   logins de serviço, nomes de usuário de banco ou o mapeamento login → frente: isso fica fora do repositório (na 162).
2. **Não mudar o formato da criptografia sozinho.** `cripto.js` precisa continuar igual ao que o MAPI gera em `checklist_app.py`:
   - `dados.json`: `{app:"co-checklist", v:1, gerado_em, hub:{acessos:{id_hub:{salt, iv, ct}}}, dados:{iv, ct}}`;
   - `id_hub` = SHA-256 de `"hub:" + MATRÍCULA`, `salt` = o do HUB (diferente: a chave do HUB foi trocada);
   - `ct` do acesso = a chave dos dados (AES-GCM 256) cifrada com a chave do HUB; `dados.ct` = o JSON dos KPIs.
   Mudança aqui tem que ser feita **junto** no MAPI.
3. **A credencial do HUB só é LIDA**: nunca apagar, copiar ou criar o banco `co-hub-acesso` (sair de todos os apps é no HUB). O teste
   `versao.test.js` confere.
4. **O service worker (`sw.js`) só mexe no que é deste app**: caches que começam com `co-checklist-v` e pedidos dentro de
   `/CO_CHECKLIST/`. Outros apps moram no mesmo endereço; apagar o cache deles quebra o offline de todo mundo. O `dados.json` vem de
   outro endereço (Worker): o próprio `app.js` guarda a cópia cifrada no cache `co-checklist-dados` e a apaga se o acesso se perder.
5. **Não carregar nada de fora**: sem CDNs, fontes externas, analytics (o `index.html` tem CSP `default-src 'self'`). As únicas exceções são
   o `connect-src` do Worker dos dados e o da **caixa de entrada** dos avisos (a mesma do Problemas Sistêmicos, `CAIXA` em `push.js`: o app só
   manda para lá a inscrição de push). Trocou a caixa? Mude `push.js` e a CSP juntos (o teste confere).
6. **Cota da Cloudflare** (conta gratuita, ~100 mil chamadas por dia somando os Workers): o app confere o `dados.json` no intervalo escolhido
   (`INTERVALOS_S` em `logica.js`: 30 s, 1, 2, 5 min ou manual; padrão 1 min) e só com a tela visível. Conta: pessoas × 3600 ÷ intervalo × horas de tela
   aberta (50 pessoas × 10 h: 1 min = 30 mil por dia; 30 s = 60 mil). Não ponha intervalo menor que 30 s nem faça o padrão menor que 1 min sem refazer a conta.
7. Acesso perdido (sem o app no perfil, chave do HUB trocada): o app apaga a cópia cifrada dos dados, desfaz a inscrição de aviso deste aparelho e
   mostra "Sem acesso".
8. **A prova da inscrição de aviso** (`macInscricao` em `push.js`) = HMAC-SHA256 do segredo de aviso do HUB sobre
   `"checklist\n" + endpoint + "\n" + p256dh + "\n" + auth`, igual a `checklist_app.mac_inscricao` no MAPI. O prefixo `checklist` separa das provas do
   Problemas Sistêmicos e do COE (mesmo segredo): não tire. O pacote traz `push:{chave}` (chave pública VAPID) e, no acesso, `tk:{iv, ct}` (o segredo,
   cifrado com a chave do HUB). Erro neles só esconde o sino.
9. **Eixo do tempo dos gráficos = horário real.** O coletor só manda os blocos de 15 min COM execução; `grafico.js` posiciona cada bloco pela hora
   (janela de 24 h = 96 blocos, terminando no último bloco recebido) e completa com zero os que faltam no acompanhamento. Não volte a espaçar por posição.
10. **A imagem de compartilhar leva só números já abertos na tela** (nada de matrícula, login ou texto de consulta; o teste confere). Sai em tema claro,
    1080 px de largura lógica e escala 2 (2160 px).

## Histórico do Magic (aba Magic)

`magic_<frente>_hist` = `{periodo: {categoria: [[bloco, total]]}}`, períodos `HOJE`, `D7`, `D14`, `D21`. **Na VLAN, os dias anteriores vêm da view materializada do dashboard
e só trazem o total (categoria `Total`)**; o HOJE vem das tabelas, por resultado. Quando isso acontece (`S.soPorTotal`), a tela **não mostra o filtro por categoria** (ele zeraria os
dias anteriores) e avisa "os dias anteriores vêm só pelo total"; o gráfico e a tabela comparam os totais. PSA e TV seguem com categorias em todos os períodos.

## Limpeza de dispositivo (desde a v1.7.0)

Ação nova do Magic (limpeza de **HGU** e **STB**; ATA quando existir). Campos **opcionais** do `dados.json`, lidos pelo MAPI direto do .242 (`limpezahgu`, módulo `limpeza_dispositivo.py`; desligada por padrão no MAPI com
`CHECKLIST_APP_LIMPEZA`): `magic_limpeza` (`{SUCESSO, NENHUM, FALHA, TOTAL, HGU, STB, ATA}` de hoje), `magic_limpeza_hist` (mesmo formato das frentes VLAN/PSA/TV, categorias Sucesso / Nenhum equipamento / Falha em todos os períodos)
e `limpeza_detalhe` (`{tipos:{TIPO:{SUCESSO, NENHUM, FALHA, TOTAL, PENDENCIAS}}, motivos:[{motivo, qtd}]}`). **Só contagens: nunca serial, designador nem mensagem.** `servicos.js` (`limpeza`, `frentesMagic`) valida e calcula;
`secLimpeza()` em `app.js` desenha o bloco "Limpeza de dispositivo · hoje" na aba Magic (cartões, por equipamento, motivos de falha) e o botão **Limpeza** do comparativo. **Sem os campos (ligada só no MAPI) não aparece nada**
(nem o botão). O texto de compartilhar ganha uma linha; a imagem de compartilhar ainda não leva a limpeza.

## Formato do JSON aberto (o que a tela usa)

`{v:1, coletado_em, fonte_id, fila:{aguardando, executando}, aguardando_frente, execucao_frente, hoje_frente, rede_magic ({FRENTE: n}),
series:{FRENTE: [[bloco "AAAA-MM-DDTHH:MM", acertos, erros]]}, acompanhamento:{colunas:["t","total",...frentes], linhas:[[bloco, total,
...]]}, bancos:{b162, b242:{total, max, estados_completos, estados}}, hardware:{cpu_pct, mem_pct, mem_total, mem_usada, uptime_s, load1,
discos:[{ponto, total, usado, pct}]}, parciais:{<bloco>: <motivo curto>}, programacao:{ativo, intervalo_min, hora_inicio, hora_fim},
limite_atraso_s}`. Um bloco que falhou na coleta vem `null` (e o nome em `parciais`): o app tem que aguentar qualquer bloco ausente.

## Onde mexer

| Quero mudar… | Onde |
|---|---|
| Cores, tamanhos, modo escuro | `<style>` no `index.html` (variáveis em `:root`) |
| Cards de cada área, textos do ⓘ | `telaAgora()`, `telaAcertos()`, `telaSaude()`, `telaEventos()` e `INFO` em `app.js` |
| Abas Magic e Manobra (telas) | `telaMagic()`, `telaManobra()` em `app.js`; contas em `servicos.js`; imagem de compartilhar: `areaMagic()`/`areaManobra()` em `cartao.js` |
| Nome e ordem das frentes, aviso de atraso, intervalos da atualização, eventos, texto do compartilhar | `logica.js` |
| Imagem de compartilhar (blocos, cores, tamanho) | `cartao.js` (`montar()` faz o plano, `renderizar()` desenha no canvas) |
| Sino (aviso no celular) | `sino()` / `alternarSino()` em `app.js`, `push.js`, eventos `push` no `sw.js` |
| Gráficos (escala, colunas, linhas, toque) | `grafico.js` (contas) e `colunasSvg()` / `telaAcompanhamento()` em `app.js` |
| Intervalo de conferência | `CONFERIR_MS` em `app.js` |
| **Quais números vêm, de onde, regras de cada consulta** | **não é aqui**: é o coletor (`agente_linux/` do MAPI) e o `checklist_app.py` |

## Antes de cada push

1. **Versão igual** em `APP_VERSION` (`app.js`), `VERSAO` (`cripto.js`), `VERSION` (`sw.js`) e nos `?v=` do `index.html`.
   Com versões diferentes o app se recarrega até elas baterem.
2. Arquivo novo que o app usa? Inclua em `CORE` no `sw.js` (e no `index.html`).
3. `npm test` e teste no navegador em ~390 px, claro e escuro.
4. `git pull` antes do push. Use merge, não force-push.

## Testar localmente, sem dados reais

```
# pacote de teste com as funções do MAPI (dados inventados), pessoa A0001 / lago-vento-pedra
MAPI_DIR=../mapi5 python tests/gerar_fixture.py
mkdir -p /tmp/site/CO_CHECKLIST && cp -r index.html *.js manifest.webmanifest icons /tmp/site/CO_CHECKLIST/
cd /tmp/site && python -m http.server 8000          # http://localhost:8000/CO_CHECKLIST/
```

Sem a credencial do HUB no navegador o app mostra "Entre pelo HUB". Para testar, grave a credencial no IndexedDB (veja `credDoHub()`
em `tests/cripto.test.js`) e responda o pedido do `dados.json` com o `pacote` da fixture (o Playwright faz isso com `page.route`).

## Estrutura

| Arquivo | Papel |
|---|---|
| `index.html` | estrutura, estilos (paleta da empresa, modo escuro), CSP, troca Agora / Acertos / Saúde |
| `app.js` | telas, ⓘ de cada card, gráficos com toque; atualização automática com contador; sino; folha de compartilhar |
| `servicos.js` | contas das abas Magic e Manobra (soma humano + robô, NS, comparativo D-7/14/21 até a mesma hora); roda também no Node |
| `logica.js` | regras de apresentação (frentes, atraso, intervalos, eventos, texto do compartilhar); roda também no Node |
| `cartao.js` | imagem de compartilhar: plano de desenho (roda no Node, testado) e desenho no canvas |
| `push.js` | inscrição de aviso no celular e entrega à caixa de entrada |
| `grafico.js` | contas dos gráficos (escala, colunas por horário real, linhas, toque); roda também no Node |
| `cripto.js` | lê a credencial do HUB e abre o `dados.json` |
| `config.js` | endereço do `dados.json` (Worker) |
| `sw.js` | cache offline só deste app |
| `manifest.webmanifest`, `icons/` | instalação no celular |
| `tests/` | criptografia (pacote do MAPI), regras, gráficos, versões e CSP |


## Modo MAPI (desde a v1.3.0)

Dentro do **HUB de Apps do MAPI** o app abre num quadro com `?mapi` na URL (`MODO_MAPI` em `app.js`): não lê a credencial do HUB, não baixa o
`dados.json`, não registra service worker e não guarda nada no aparelho. Avisa `co-checklist:pronto` (só o aviso) e o MAPI responde
`co-checklist:dados` com o conteúdo já aberto (`{dados}` ou `{erro}`); só vale a mensagem da janela pai. Cada atualização automática repete o pedido.
Fora de um quadro, `?mapi` não muda nada (o login do HUB continua obrigatório). O MAPI só entrega os dados a quem tem o app liberado na matrícula.
Não mude os nomes das mensagens sem mudar `hub_embed.py` do MAPI junto. Testes: `tests/modo_mapi.test.js`.
