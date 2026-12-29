// Contas das abas Manobra (hoje) e Magic (servicos.js). Números inventados.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const S = require('../servicos.js');
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'pacote.json'), 'utf8')).esperado;

const M = { v: 1, dia: '2026-11-12', gerado_em: '2026-11-12T15:05:00', corte_min: 5, h: [100, 90, 60], r: [300, 300, 290],
  espera_media_s: { h: 120, r: 4 }, pendentes: { h: 2, r: 1 }, espera_max_s: { h: 300, r: 20 },
  serie: [['09:00', 5, 5, 4, 20, 20, 20], ['09:15', 0, 0, 0, 30, 30, 29]] };

test('manobra: humano, robô e os dois juntos', () => {
  const x = S.manobra(M);
  assert.deepStrictEqual([x.h.vol, x.h.at, x.h.cor], [100, 90, 60]);
  assert.deepStrictEqual([x.t.vol, x.t.at, x.t.cor], [400, 390, 350]);        // total = humano + robô
  assert.strictEqual(x.h.ns, 60 / 90);
  assert.strictEqual(x.r.ns, 290 / 300);
  assert.strictEqual(x.t.ns, 350 / 390);                                      // NS do total: soma dos dois, não média dos NS
  assert.deepStrictEqual([x.partes.h, x.partes.r], [0.25, 0.75]);
  assert.strictEqual(x.corte, 5);
});

test('manobra: sem atendidas não há NS, sem solicitações não há participação', () => {
  const x = S.manobra({ h: [3, 0, 0], r: [0, 0, 0] });
  assert.strictEqual(x.h.ns, null);
  assert.strictEqual(x.r.ns, null);
  assert.strictEqual(S.manobra({ h: [0, 0, 0], r: [0, 0, 0] }).partes.h, null);
  assert.strictEqual(S.manobra(null), null);
  assert.strictEqual(S.manobra({ h: [1, 1, 1] }), null);
});

test('manobra: pontos do gráfico (humano, robô por bloco) e o dado é de hoje?', () => {
  assert.deepStrictEqual(S.manobraPontos(M), [['2026-11-12T09:00', 5, 20], ['2026-11-12T09:15', 0, 30]]);
  assert.deepStrictEqual(S.manobraPontos(null), []);
  assert.strictEqual(S.ehDeHoje(M, '2026-11-12'), true);
  assert.strictEqual(S.ehDeHoje(M, '2026-11-13'), false);
});

test('robô na manobra: porcentagens por dia, o dia de hoje e o filtro de dias', () => {
  const m = { dia: '2026-11-19', robo: [{ dia: '2026-11-19', total: 562, robo: 328, realizadas: 158 }, { dia: '2026-11-18', total: 1280, robo: 663, realizadas: 304 }, { dia: '2026-11-15', total: 0, robo: 0, realizadas: 0 }] };
  const r = S.robo(m);
  assert.strictEqual(r.dias.length, 3);
  assert.ok(Math.abs(r.hoje.pctRobo - 328 / 562) < 1e-12);                  // % ações do robô
  assert.ok(Math.abs(r.hoje.pctManobras - 158 / 562) < 1e-12);              // % manobras (realizadas pelo robô ÷ total)
  assert.strictEqual(r.dias[2].pctRobo, null);                              // dia sem tratativa: sem porcentagem
  assert.deepStrictEqual(S.robo(m, 2).dias.map(d => d.dia), ['2026-11-19', '2026-11-18']);   // filtro: os N dias mais novos
  assert.strictEqual(S.robo(m, 2).disponiveis, 3);
  assert.strictEqual(S.robo({ dia: 'x', robo: [{ dia: 'y', total: 1, robo: 1, realizadas: 1 }] }).hoje, null);   // sem o dia de hoje na lista
  assert.strictEqual(S.robo({}), null);
  assert.strictEqual(S.robo({ robo: null }), null);                         // a consulta falhou no MAPI: o app avisa
  assert.strictEqual(S.robo(null), null);
});

test('robô na manobra: êxito = realizadas ÷ finalizadas do robô (falhas e outros motivos contam contra; sem finalização não entra)', () => {
  const m = { dia: '2026-11-19', robo: [{ dia: '2026-11-19', total: 100, robo: 60, realizadas: 30 }, { dia: '2026-11-18', total: 200, robo: 100, realizadas: 70 }],
    robo_motivos: [{ dia: '2026-11-19', motivo: 'Manobra realizada', qtd: 30 }, { dia: '2026-11-19', motivo: 'Falha na manobra', qtd: 20 }, { dia: '2026-11-19', motivo: null, qtd: 10 },
      { dia: '2026-11-18', motivo: 'Manobra realizada', qtd: 70 }, { dia: '2026-11-18', motivo: 'Falha na manobra', qtd: 20 }, { dia: '2026-11-18', motivo: 'Cliente sem sinal', qtd: 10 }] };
  const r = S.robo(m);
  assert.ok(Math.abs(r.hoje.exito - 30 / 50) < 1e-12);                      // hoje: 30 de 50 finalizadas (os 10 sem finalização ficam fora)
  assert.ok(Math.abs(r.exito - 100 / 150) < 1e-12);                         // período: 100 de 150 finalizadas
  assert.deepStrictEqual(r.motivos.map(x => [x.motivo, x.qtd]), [['Manobra realizada', 100], ['Falha na manobra', 40], ['Cliente sem sinal', 10], [null, 10]]);   // sem finalização por último
  assert.strictEqual(r.motivos[3].pct, null);
  assert.ok(Math.abs(r.motivos[1].pct - 40 / 150) < 1e-12);
  const so7 = S.robo(m, 1);                                                  // filtro de 1 dia: só os motivos de hoje
  assert.deepStrictEqual(so7.motivos.map(x => x.qtd), [30, 20, 10]);
  assert.strictEqual(S.EXITO, 'Manobra realizada');
  // sem os motivos (consulta indisponível), o êxito usa todas as tratativas do robô como base
  const sem = S.robo({ dia: '2026-11-19', robo: [{ dia: '2026-11-19', total: 100, robo: 60, realizadas: 30 }] });
  assert.strictEqual(sem.motivos, null);
  assert.ok(Math.abs(sem.hoje.exito - 0.5) < 1e-12);
});

const H = { HOJE: { A: [[0, 5], [1, 5], [10, 7]], B: [[1, 1]] }, D7: { A: [[0, 4], [1, 4], [2, 4], [50, 9]], B: [[1, 2]] }, D14: { A: [[0, 1]] } };

test('magic: categorias e vetores de 96 blocos', () => {
  assert.deepStrictEqual(S.categorias(H), ['A', 'B']);
  assert.strictEqual(S.vetor(H, 'HOJE', null).length, 96);
  assert.strictEqual(S.vetor(H, 'HOJE', null)[1], 6);                         // todas as categorias somadas
  assert.strictEqual(S.vetor(H, 'HOJE', 'B')[1], 1);
  assert.strictEqual(S.vetor(H, 'D21', null).reduce((a, b) => a + b, 0), 0);
});

test('magic: bloco de agora e o comparativo só até a mesma hora', () => {
  assert.strictEqual(S.slotAgora('2026-11-12T15:05:02-03:00'), 60);
  assert.strictEqual(S.slotAgora('2026-11-12T00:14'), 0);
  assert.strictEqual(S.slotAgora('lixo'), null);
  const c = S.comparativo(H, null, '2026-11-12T00:40:00');                    // agora = bloco 2 (00:30)
  const por = Object.fromEntries(c.map(x => [x.periodo, x]));
  assert.strictEqual(por.HOJE.total, 11);                                     // blocos 0 a 2 de hoje: 5 + 6 + 0
  assert.strictEqual(por.D7.total, 4 + 6 + 4);                                // o bloco 50 de D7 ainda não "aconteceu" às 00:40
  assert.strictEqual(por.D21.total, 0);
  assert.strictEqual(por.D21.difPct, null);                                   // sem base
  assert.ok(Math.abs(por.D7.difPct - 100 * (11 - 14) / 14) < 1e-9);
  assert.strictEqual(por.HOJE.difPct, null);
});

test('magic: séries do gráfico (hoje só até agora, nos outros dias inteiros)', () => {
  const s = S.seriesLinhas(H, null, '2026-11-12T02:50:00');                   // bloco 11
  const hoje = s.find(x => x.k === 'HOJE').valores;
  assert.strictEqual(hoje[10], 7);
  assert.strictEqual(hoje[11], 0);
  assert.strictEqual(hoje[12], null);                                         // o futuro não é desenhado como zero
  assert.strictEqual(s.find(x => x.k === 'D7').valores[50], 9);
  assert.deepStrictEqual(s.map(x => x.k), ['HOJE', 'D7', 'D14']);             // período sem dado não vira linha
  assert.strictEqual(S.rotulosSlots()[53], '13:15');
});

test('fixture do MAPI: os blocos novos vêm no formato que o app lê', () => {
  assert.ok(S.manobra(fx.manobra_hoje).t.vol > 0);
  ['vlan', 'psa', 'tv'].forEach(k => {
    assert.ok(fx['magic_' + k].TOTAL > 0, k);
    const c = S.comparativo(fx['magic_' + k + '_hist'], null, fx.coletado_em);
    assert.strictEqual(c.length, 4, k);
    assert.ok(c.every(x => x.total >= 0), k);
  });
  assert.strictEqual(S.parteDoTotal(25, 100), 25);
  assert.strictEqual(S.parteDoTotal(1, 0), null);
});

test('magic: histórico só por total (D-7/14/21 da VLAN) não vira filtro por categoria e soma certo', () => {
  const V = { HOJE: { Corrigido: [[0, 5], [1, 5]], 'Sem falhas': [[1, 2]] }, D7: { Total: [[0, 4], [1, 9]] }, D14: { Total: [[1, 6]] } };
  assert.strictEqual(S.soPorTotal(V), true);
  assert.deepStrictEqual(S.categoriasFiltro(V), []);
  assert.strictEqual(S.vetor(V, 'HOJE', null)[1], 7);                          // hoje: todas as categorias somadas
  assert.strictEqual(S.vetor(V, 'D7', null)[1], 9);
  const c = S.comparativo(V, null, '2026-12-16T00:15:00');                      // até o bloco 1
  assert.deepStrictEqual(c.map(x => x.total), [12, 13, 6, 0]);
  assert.ok(Math.abs(c[1].difPct - (100 * (12 - 13) / 13)) < 1e-9);
  // PSA/TV (todos os períodos com categorias) continuam filtráveis, mesmo que um dia não tenha uma das categorias
  assert.strictEqual(S.soPorTotal(H), false);
  assert.deepStrictEqual(S.categoriasFiltro(H), ['A', 'B']);
  assert.strictEqual(S.soPorTotal({ HOJE: { Total: [[0, 1]] }, D7: { Total: [[0, 1]] } }), false);   // tudo Total: nada a esconder
  assert.strictEqual(S.soPorTotal(null), false);
});

// ---------- Limpeza de dispositivo (HGU/STB) ----------
const LIMPEZA = {
  magic_limpeza: { SUCESSO: 4, NENHUM: 3, FALHA: 7, TOTAL: 14, HGU: 5, STB: 2, ATA: 1 },
  limpeza_detalhe: { v: 1, dia: '2026-12-29', gerado_em: '2026-12-29T08:35:00', tipos: {
    HGU: { SUCESSO: 2, NENHUM: 3, FALHA: 0, TOTAL: 5, PENDENCIAS: 1 }, STB: { SUCESSO: 1, NENHUM: 0, FALHA: 1, TOTAL: 2, PENDENCIAS: 0 },
    'N/I': { SUCESSO: 0, NENHUM: 0, FALHA: 6, TOTAL: 6, PENDENCIAS: 0 } },
    motivos: [{ motivo: 'ACS: timeout', qtd: 1 }, { motivo: 'SDU: 401 não autorizado', qtd: 6 }] } };

test('limpeza: totais, por tipo e motivos ordenados com % das falhas', () => {
  const x = S.limpeza(LIMPEZA);
  assert.deepStrictEqual(x.tot, { SUCESSO: 4, NENHUM: 3, FALHA: 7, TOTAL: 14 });
  assert.strictEqual(x.pctFalha, 0.5);
  assert.deepStrictEqual(x.tipos.map(t => t.nome), ['HGU', 'STB', 'Tipo não informado']);
  assert.strictEqual(x.tipos[0].PENDENCIAS, 1);
  assert.deepStrictEqual(x.motivos.map(m => m.motivo), ['SDU: 401 não autorizado', 'ACS: timeout']);   // do maior para o menor
  assert.strictEqual(x.motivos[0].pct, 6 / 7);
  assert.strictEqual(x.dia, '2026-12-29');
});

test('limpeza: sem o bloco, ou com número inválido, não há tela (o app antigo/ligado só no MAPI segue sem)', () => {
  assert.strictEqual(S.limpeza(null), null);
  assert.strictEqual(S.limpeza({}), null);
  assert.strictEqual(S.limpeza({ magic_limpeza: { SUCESSO: 1, NENHUM: 0, FALHA: '2', TOTAL: 3 } }), null);
  assert.strictEqual(S.limpeza({ magic_limpeza: { SUCESSO: -1, NENHUM: 0, FALHA: 0, TOTAL: 0 } }), null);
});

test('limpeza: só o total (sem detalhe) ainda mostra os cartões; dia sem execução não divide por zero', () => {
  const x = S.limpeza({ magic_limpeza: { SUCESSO: 0, NENHUM: 0, FALHA: 0, TOTAL: 0 } });
  assert.strictEqual(x.pctFalha, null);
  assert.deepStrictEqual([x.tipos.length, x.motivos.length], [0, 0]);
  assert.strictEqual(S.limpeza({ magic_limpeza: { SUCESSO: 1, NENHUM: 0, FALHA: 0, TOTAL: 1 } }).motivos.length, 0);
});

test('limpeza: lixo no detalhe não derruba a tela', () => {
  const x = S.limpeza({ magic_limpeza: LIMPEZA.magic_limpeza, limpeza_detalhe: { tipos: { HGU: null, STB: { TOTAL: 'x' } }, motivos: [null, { motivo: 3, qtd: 1 }, { motivo: 'ok', qtd: -1 }] } });
  assert.strictEqual(x.tipos.length, 2);
  assert.strictEqual(x.tipos[1].TOTAL, 0);
  assert.strictEqual(x.motivos.length, 0);
});

test('limpeza: o botão do comparativo só existe quando o MAPI manda os dados', () => {
  assert.deepStrictEqual(S.frentesMagic({}).map(f => f[0]), ['vlan', 'psa', 'tv']);
  assert.deepStrictEqual(S.frentesMagic(null).map(f => f[0]), ['vlan', 'psa', 'tv']);
  assert.deepStrictEqual(S.frentesMagic(LIMPEZA).map(f => f[0]), ['vlan', 'psa', 'tv', 'limpeza']);
  assert.deepStrictEqual(S.frentesMagic({ magic_limpeza_hist: { HOJE: { Sucesso: [[1, 2]] } } }).map(f => f[0]), ['vlan', 'psa', 'tv', 'limpeza']);
});

test('limpeza: o comparativo usa o mesmo formato das outras frentes (histórico com categorias em todos os períodos)', () => {
  const H = { HOJE: { Sucesso: [[31, 2], [32, 1]], Falha: [[32, 5]] }, D7: { Sucesso: [[32, 4]], Falha: [[33, 2]] } };
  assert.strictEqual(S.soPorTotal(H), false);
  assert.deepStrictEqual(S.categoriasFiltro(H), ['Sucesso', 'Falha']);
  const c = S.comparativo(H, null, '2026-12-29T08:20:00');                    // 08:20 = bloco 33
  assert.strictEqual(c.find(x => x.periodo === 'HOJE').total, 8);
  assert.strictEqual(c.find(x => x.periodo === 'D7').total, 6);
  assert.strictEqual(S.comparativo(H, 'Falha', '2026-12-29T08:20:00').find(x => x.periodo === 'HOJE').total, 5);
});
