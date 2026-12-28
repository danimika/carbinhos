import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Medidas } from './medidas.ts';
import { listaDeCompras } from './compras.ts';
import { comEstoque, comprei, darBaixa, descontar, devolver, diasParaUsar, textoUsar, precisaVer, qtdEstoque, textoEstoque, totalDe, partesDe, usoDaReceita, type ItemEstoque, quaseAcabando, textoSobrou, temSobra } from './estoque.ts';
import type { Item, Receita, Substituicao, Unidade } from './tipos.ts';

const U = [['colher_sopa', 'colher de sopa', 15, null], ['ml', 'ml', 1, null], ['un', 'unidade', null, null], ['g', 'g', null, 1], ['kg', 'kg', null, 1000], ['caixinha', 'caixinha', null, null]]
  .map(([codigo, nome, ml, gramas]) => ({ codigo, nome, ml, gramas, abrev: null }) as Unidade);
const M = new Medidas(U, []);
const est = (x: Partial<ItemEstoque>): ItemEstoque => ({
  id: '1', ingrediente: 'creme de leite', tipo: 'embalagem', unidade: 'ml', embalagem: 'caixinha', tamanho: 200, fechadas: 4, outros: [], abertaTam: null, resto: 0,
  abertaEm: null, vistoEm: null, avisoDias: 4, duraDias: null, usarAte: null, nivel: 'tenho', versao: 1, ...x,
});
const it = (qtd: Item['qtd'], unidade: string, ingrediente: string, extra: Partial<Item> = {}): Item => ({ qtd, unidade, ingrediente, obs: '', aGosto: false, ...extra });
const rec = (id: string, itens: Item[]): Receita => ({
  id, nome: id, rendimento: '', tempo: '', insta: '', foto: '', obs: '', tags: [], categoria: '', favorita: false, rascunho: false, nutricao: null, grupos: [{ nome: '', itens }], passos: [],
});

/** Faz e desfaz, como o Provedor grava. */
const vaiVolta = (i: ItemEstoque, q: number, abrir?: number) => {
  const d = descontar(i, q, '2026-12-21', abrir);
  return devolver(d.item, { qtd: d.usado, abertaAntes: i.abertaEm, abertas: d.abertas, abertaTamAntes: i.resto > 0 ? (i.abertaTam ?? i.tamanho) : null });
};

test('30 ml de 4 caixinhas: abre uma e sobram 170 ml; no dia seguinte sai da aberta', () => {
  const a = descontar(est({}), 30, '2026-12-20').item;
  assert.deepEqual([a.fechadas, a.resto, a.abertaEm], [3, 170, '2026-12-20']);
  const b = descontar(a, 50, '2026-12-21').item;
  assert.deepEqual([b.fechadas, b.resto, b.abertaEm], [3, 120, '2026-12-20']);
  assert.equal(textoEstoque(b), '3 caixinhas fechadas + 1 aberta');
});

test('gasta a aberta inteira, embalagens exatas e mais do que tem', () => {
  const a = descontar(est({ fechadas: 1, resto: 170, abertaEm: '2026-12-20' }), 170, '2026-12-21').item;
  assert.deepEqual([a.fechadas, a.resto, a.abertaEm], [1, 0, null]);
  const b = descontar(est({}), 400, '2026-12-21').item;
  assert.deepEqual([b.fechadas, b.resto], [2, 0]);
  const c = descontar(est({ fechadas: 1 }), 250, '2026-12-21');
  assert.deepEqual([c.item.fechadas, c.item.resto, c.usado, c.falta], [0, 0, 200, 50]);
  const d = descontar(est({ fechadas: 2, resto: 20, abertaEm: '2026-12-01' }), 50, '2026-12-21').item;
  assert.deepEqual([d.fechadas, d.resto, d.abertaEm], [1, 170, '2026-12-21']); // abriu outra: a data é a da nova
});

test('desfazer devolve e volta a ser fechada quando completa', () => {
  assert.deepEqual(vaiVolta(est({}), 30), est({}));
  const j = est({ fechadas: 2, resto: 20, abertaTam: 200, abertaEm: '2026-12-01' });
  assert.deepEqual(vaiVolta(j, 50), j);
  // movimento de antes dos tamanhos: usa o tamanho do item
  assert.deepEqual(devolver(est({ fechadas: 3, resto: 170, abertaEm: '2026-12-20' }), { qtd: 30, abertaAntes: null }), est({}));
});

test('acabou / joguei fora: some só a aberta; aviso depois dos dias e do "ainda tenho"', () => {
  const i = est({ fechadas: 3, resto: 170, abertaEm: '2026-12-20' });
  const b = darBaixa(i);
  assert.deepEqual([b.item.fechadas, b.item.resto, b.usado, totalDe(b.item)], [3, 0, 170, 600]);
  assert.equal(precisaVer(i, '2026-12-23'), false);
  assert.equal(precisaVer(i, '2026-12-24'), true);
  assert.equal(precisaVer({ ...i, vistoEm: '2026-12-24' }, '2026-12-25'), false);
});

test('por peso: só o total', () => {
  const i = est({ tipo: 'total', unidade: 'g', fechadas: 0, resto: 1000 });
  assert.equal(descontar(i, 600, '2026-12-21').item.resto, 400);
  assert.deepEqual([qtdEstoque(1500, 'g'), qtdEstoque(2150, 'ml'), qtdEstoque(1000, 'ml')], ['1½ kg', '2,15 L', '1 L']);
  assert.equal(devolver(i, { qtd: 200, abertaAntes: null }).resto, 1200);
});

test('uso da receita: multiplica, soma, converte e entra na receita ligada', () => {
  const base = rec('base', [it(100, 'ml', 'creme de leite')]);
  const r = rec('r', [it(2, 'colher_sopa', 'creme de leite'), it(1, 'caixinha', 'creme de leite'), it(null, '', 'base', { receita: 'base' }), it(50, 'ml', 'creme de leite fresco')]);
  const u = usoDaReceita(r, 2, [r, base], [est({})], M);
  assert.equal(u.length, 1); // "fresco" é outro ingrediente
  assert.equal(u[0].opcoes[0].qtd, 60 + 400 + 200);
});

test('uso: alternativa em estoque, sem conversão, opcional e tempero', () => {
  const nata = est({ id: '2', ingrediente: 'nata', embalagem: 'pote', unidade: 'g', tamanho: 300 });
  const r = rec('r', [
    it(100, 'ml', 'creme de leite', { alternativas: [it(80, 'g', 'nata')] }),
    it(2, 'colher_sopa', 'requeijão'), it(1, 'un', 'ovo', { opcional: true }), it(1, 'colher_sopa', 'orégano'),
  ]);
  const u = usoDaReceita(r, 1, [r], [
    est({ fechadas: 0 }), nata, est({ id: '3', ingrediente: 'requeijão', unidade: 'g' }),
    est({ id: '4', ingrediente: 'ovos', tipo: 'total', unidade: 'un', resto: 12 }), est({ id: '5', ingrediente: 'orégano', tipo: 'nivel' }),
  ], M);
  const e = (x: (typeof u)[number]) => x.opcoes.find((o) => o.estoque === x.escolhida)!;
  assert.deepEqual(u.map((x) => [x.pedido, x.escolhida, e(x).qtd, x.opcional]), [['creme de leite', '2', 80, false], ['requeijão', '3', null, false], ['ovo', '4', 1, true], ['orégano', '5', 0, false]]);
  assert.deepEqual(u[0].opcoes.map((o) => [o.estoque, o.qtd]), [['1', 100], ['2', 80]]); // dá para trocar na hora
});

test('lista de compras: tira o que tem, pede só o que falta e não arrisca sem conversão', () => {
  const r = rec('r', [
    it(500, 'ml', 'creme de leite'), it(800, 'g', 'patinho'), it(3, 'un', 'ovo'), it(2, 'colher_sopa', 'requeijão'),
    it(null, '', 'orégano', { aGosto: true }), it(1, 'colher_sopa', 'páprica'), it(50, 'g', 'coco'),
  ]);
  const estoque = [
    est({ fechadas: 1, resto: 150, abertaEm: '2026-12-01' }), est({ id: '2', ingrediente: 'patinho', tipo: 'total', unidade: 'g', resto: 300 }),
    est({ id: '3', ingrediente: 'ovos', tipo: 'total', unidade: 'un', resto: 12 }), est({ id: '4', ingrediente: 'requeijão', unidade: 'g' }),
    est({ id: '5', ingrediente: 'orégano', tipo: 'nivel' }), est({ id: '6', ingrediente: 'páprica', tipo: 'nivel', nivel: 'acabando' }),
  ];
  const c = comEstoque(listaDeCompras([{ receita: r, fator: 1 }], [r], M), estoque, M, '2026-12-22');
  assert.deepEqual(c.linhas.map((l) => [l.nome, l.qtd, l.comprar ?? null]), [
    ['coco', '50 g', null], ['creme de leite', '1 caixinha de 200 ml', 1], ['páprica', '1 colher de sopa', 0], ['patinho', '500 g', 500], ['requeijão', '2 colheres de sopa', 1],
  ]);
  assert.match(c.linhas[1].nota ?? '', /há 21 dias: confira, faltam 150 ml/);
  assert.deepEqual(c.emCasa.map((l) => l.nome), ['ovo', 'orégano']);
  assert.deepEqual(c.aGosto, []);
  // comprou o que faltava: sai da lista
  const depois = comEstoque(listaDeCompras([{ receita: r, fator: 1 }], [r], M), [comprei(estoque[0], 1)], M, '2026-12-22');
  assert.equal(depois.emCasa[0].nome, 'creme de leite');
  assert.equal(comprei(estoque[5], 0).nivel, 'tenho');
});

const S = ([['adoçante', 8, 'colher_cha', 'Truvia', 3, 'colher_cha'], ['adoçante', 3, 'colher_cha', 'eritritol', 4, 'colher_cha'], ['cebola', 1, 'un', 'cebola em pó', 1, 'colher_cha']] as const)
  .map(([ingrediente, qtd, unidade, ingrediente_equiv, qtd_equiv, unidade_equiv], id) => ({ id, ingrediente, qtd, unidade, ingrediente_equiv, qtd_equiv, unidade_equiv, obs: null }) as Substituicao);
const MS = new Medidas([...U, { codigo: 'colher_cha', nome: 'colher de chá', ml: 5, gramas: null, abrev: null } as Unidade], [
  { id: 1, ingrediente: 'Truvia', qtd: 1, unidade: 'colher_cha', qtd_equiv: 4, unidade_equiv: 'g', obs: null }, { id: 2, ingrediente: 'eritritol', qtd: 1, unidade: 'colher_cha', qtd_equiv: 4, unidade_equiv: 'g', obs: null },
]);
const truvia = est({ id: 't', ingrediente: 'Truvia', embalagem: 'pote', unidade: 'g', tamanho: 270, fechadas: 1 });
const eri = est({ id: 'e', ingrediente: 'eritritol', embalagem: 'pacote', unidade: 'g', tamanho: 500, fechadas: 1 });

test('substituição: cada adoçante na sua quantidade; o ⓘ da receita e o costume escolhem', () => {
  const r = rec('r', [it(8, 'colher_cha', 'adoçante')]);
  const uso = (naReceita = {}, costume = {}) => usoDaReceita(r, 1, [r], [truvia, eri], MS, S, naReceita, costume)[0];
  assert.deepEqual(uso().opcoes.map((o) => [o.estoque, Math.round(o.qtd!)]), [['t', 12], ['e', 43]]);
  assert.equal(uso().escolhida, 't');
  assert.equal(uso({}, { adocante: 'eritritol' }).escolhida, 'e');
  assert.equal(uso({ adocante: 'truvia' }, { adocante: 'eritritol' }).escolhida, 't');
  assert.equal(uso({ adocante: 'xilitol' }).escolhida, ''); // usou um que não está no estoque
});

test('cebola: fresca conta, em pó é tempero; o costume não passa na frente da que está no estoque', () => {
  const r = rec('r', [it(1, 'un', 'cebola')]);
  const ceb = est({ id: 'c', ingrediente: 'cebola', tipo: 'total', unidade: 'un', resto: 3 });
  const po = est({ id: 'p', ingrediente: 'cebola em pó', tipo: 'nivel' });
  const u = usoDaReceita(r, 1, [r], [ceb, po], MS, S, {}, { cebola: 'cebola em po' })[0];
  assert.deepEqual([u.escolhida, u.opcoes.map((o) => o.qtd)], ['c', [1, 0]]);
  assert.deepEqual(usoDaReceita(r, 1, [r], [po], MS, S), []); // só tempero: nem pergunta
});

test('lista: avisa que tem substituto, e só tira quando a pessoa diz que vai usar', () => {
  const r = rec('r', [it(8, 'colher_cha', 'adoçante')]);
  const l = listaDeCompras([{ receita: r, fator: 1 }], [r], MS);
  const a = comEstoque(l, [truvia], MS, '2026-12-22', S);
  assert.deepEqual([a.linhas[0].nome, a.linhas[0].outros?.map((x) => x.id), a.emCasa.length], ['adoçante', ['t'], 0]);
  const b = comEstoque(l, [truvia], MS, '2026-12-22', S, { adocante: 'truvia' });
  assert.deepEqual([b.linhas.length, b.emCasa[0].nome, b.emCasa[0].troca], [0, 'Truvia', true]);
  const c = comEstoque(l, [{ ...truvia, fechadas: 0, resto: 5 }], MS, '2026-12-22', S, { adocante: 'truvia' });
  assert.deepEqual([c.linhas[0].nome, c.linhas[0].qtd], ['Truvia', '1 pote de 270 g']);
});

const coco = (x: Partial<ItemEstoque> = {}) => est({ ingrediente: 'coco', embalagem: 'pacote', unidade: 'g', tamanho: 1000, fechadas: 2, outros: [{ tamanho: 500, fechadas: 1 }], ...x });

test('tamanhos diferentes: soma, abre o menor ou o escolhido, e passa para o próximo', () => {
  assert.equal(totalDe(coco()), 2500);
  assert.equal(textoEstoque(coco()), '1 pacote de 500 g + 2 de 1 kg fechados');
  const a = descontar(coco(), 100, '2026-12-21');
  assert.deepEqual([a.item.outros[0].fechadas, a.item.fechadas, a.item.resto, a.item.abertaTam, a.abertas], [0, 2, 400, 500, [500]]);
  assert.equal(textoEstoque(a.item), '2 pacotes fechados + 1 aberto');
  const b = descontar(coco(), 100, '2026-12-21', 1000);
  assert.deepEqual([b.item.outros[0].fechadas, b.item.fechadas, b.item.resto, b.item.abertaTam], [1, 1, 900, 1000]);
  const c = descontar(coco(), 700, '2026-12-21');
  assert.deepEqual([c.abertas, c.item.resto, c.item.fechadas], [[500, 1000], 800, 1]);
  const d = descontar(coco(), 3000, '2026-12-21');
  assert.deepEqual([totalDe(d.item), d.usado, d.falta, d.abertas], [0, 2500, 500, [500, 1000, 1000]]);
});

test('tamanhos diferentes: desfazer devolve as embalagens certas', () => {
  for (const i of [coco(), coco({ resto: 300, abertaTam: 1000, abertaEm: '2026-12-01' }), coco({ resto: 300, abertaTam: 500, abertaEm: '2026-12-01' })])
    for (const q of [100, 300, 500, 700, 800, 1500, 2500]) for (const t of [undefined, 500, 1000]) assert.deepEqual(vaiVolta(i, q, t), i, `${i.resto} ${q} ${t}`);
  // jogou a aberta fora antes de desfazer: volta só o que a receita usou
  const f = descontar(coco(), 100, '2026-12-21');
  const v = devolver(darBaixa(f.item).item, { qtd: 100, abertaAntes: null, abertas: f.abertas, abertaTamAntes: null });
  assert.equal(totalDe(v), 2100);
});

test('comprei outro tamanho: vira o sugerido, e a aberta continua sendo do tamanho antigo', () => {
  const i = est({ fechadas: 1, resto: 150, abertaEm: '2026-12-20' });
  const a = comprei(i, 2, 1000);
  assert.deepEqual([a.tamanho, a.fechadas, a.outros, a.abertaTam, totalDe(a)], [1000, 2, [{ tamanho: 200, fechadas: 1 }], 200, 2350]);
  const b = comprei(a, 1, 200);
  assert.deepEqual([b.tamanho, b.fechadas, b.outros], [200, 2, [{ tamanho: 1000, fechadas: 2 }]]);
  assert.equal(comprei(i, 1).fechadas, 2);
});

test('perecível: conta os dias, recomeça só se tinha acabado, e congelado sai da conta', () => {
  const c = est({ ingrediente: 'patinho', tipo: 'total', unidade: 'g', fechadas: 0, resto: 500, duraDias: 3, usarAte: '2026-12-23' });
  assert.equal(diasParaUsar(c, '2026-12-22'), 1);
  assert.deepEqual([1, 0, -1, -2, 3].map(textoUsar), ['usar até amanhã', 'usar hoje', 'era para usar até ontem', 'era para usar há 2 dias', 'usar em até 3 dias']);
  assert.equal(comprei(c, 300, 1, '2026-12-22').usarAte, '2026-12-23'); // o mais antigo manda
  const zerado = { ...c, resto: 0 };
  assert.equal(diasParaUsar(zerado, '2026-12-22'), null);
  assert.equal(comprei(zerado, 300, 1, '2026-12-30').usarAte, '2027-01-02');
  assert.equal(diasParaUsar({ ...c, usarAte: null }, '2026-12-22'), null);
  assert.equal(comprei(est({ fechadas: 0 }), 1, 200, '2026-12-22').usarAte, null);
});

test('genérico: gordura só falta quando não tem nenhuma; a de costume vem primeiro e o Fiz deixa escolher', () => {
  const G = ['azeite', 'manteiga', 'óleo de coco'].map((n, i): Substituicao => ({ id: i, so_ida: true, ingrediente: 'gordura', qtd: 1, unidade: 'colher_sopa', ingrediente_equiv: n, qtd_equiv: 1, unidade_equiv: 'colher_sopa', obs: null }));
  const r = rec('p', [it(2, 'colher_sopa', 'gordura')]);
  const l = listaDeCompras([{ receita: r, fator: 1 }], [r], M);
  const oleo = est({ id: 'o', ingrediente: 'óleo de coco', tamanho: 500, fechadas: 1 });
  const mant = est({ id: 'm', ingrediente: 'manteiga', tamanho: 200, fechadas: 1 });
  const ver = (e: ItemEstoque[], t = {}) => { const c = comEstoque(l, e, M, '2026-12-22', G, t); return [c.linhas.map((x) => x.nome), c.emCasa.map((x) => x.nota!.split(':')[0])]; };
  assert.deepEqual(ver([]), [['gordura'], []]);
  assert.deepEqual(ver([oleo]), [[], ['pode ser óleo de coco']]);
  assert.deepEqual(ver([oleo, mant]), [[], ['pode ser manteiga']]);
  assert.deepEqual(ver([oleo, mant], { gordura: 'oleo de coco' }), [[], ['pode ser óleo de coco']]);
  assert.deepEqual(ver([oleo, { ...mant, fechadas: 0 }], { gordura: 'manteiga' }), [[], ['pode ser óleo de coco']]); // a de costume acabou
  assert.deepEqual(ver([{ ...oleo, fechadas: 0, resto: 10 }]), [['gordura'], []]); // não é o bastante
  const [u] = usoDaReceita(r, 1, [r], [oleo, mant], M, G);
  assert.deepEqual([u.pedido, u.opcoes.map((o) => [o.estoque, o.qtd]), u.escolhida], ['gordura', [['m', 30], ['o', 30]], 'm']);
  // quem pede manteiga continua pedindo manteiga
  const m = rec('q', [it(1, 'colher_sopa', 'manteiga')]);
  assert.deepEqual(comEstoque(listaDeCompras([{ receita: m, fator: 1 }], [m], M), [oleo], M, '2026-12-22', G).linhas.map((x) => [x.nome, x.outros?.length ?? 0]), [['manteiga', 0]]);
});

test('gema e clara saem dos ovos: do mesmo ovo saem as duas', () => {
  const ovos = est({ id: 'o', ingrediente: 'ovo', tipo: 'total', unidade: 'un', fechadas: 0, resto: 5 });
  const ver = (itens: Item[], fator = 1) => {
    const r = rec('b', itens);
    const l = listaDeCompras([{ receita: r, fator }], [r], M);
    const c = comEstoque(l, [ovos], M, '2026-12-22');
    const [u] = usoDaReceita(r, fator, [r], [ovos], M);
    return [l.linhas.map((x) => x.nome + ' ' + x.qtd), c.linhas.map((x) => x.nome + ' ' + x.qtd), u.opcoes[0].qtd, u.opcoes[0].receita.join(' + '), u.opcional];
  };
  assert.deepEqual(ver([it(3, 'un', 'gemas'), it(3, 'un', 'claras')]), [['ovo 3'], [], 3, '3 (para 3 gemas e 3 claras)', false]);
  assert.deepEqual(ver([it(3, 'un', 'gema'), it(6, 'un', 'clara')]), [['ovo 6'], ['ovo 1 unidade'], 6, '6 (para 3 gemas e 6 claras)', false]);
  assert.deepEqual(ver([it(1, 'un', 'ovo'), it(1, 'un', 'gema')], 2), [['ovo 4'], [], 4, '2 + 2 (para 2 gemas)', false]);
  // a gema opcional sai dos ovos que já vão ser abertos para as claras
  assert.deepEqual(ver([it(2, 'un', 'clara'), it(1, 'un', 'gema', { opcional: true })]), [['ovo 2'], [], 2, '2 (para 2 claras)', false]);
  assert.deepEqual(ver([it(1, 'un', 'gema', { opcional: true })]), [['ovo 1'], [], 1, '1 (para 1 gema)', true]);
});

test('depois do Fiz: quanto sobrou, o que está quase acabando e os temperos usados', () => {
  const creme = est({ id: 'c', ingrediente: 'creme de leite', tamanho: 200, fechadas: 2, resto: 60, unidade: 'ml', embalagem: 'caixinha' });
  assert.equal(textoSobrou(creme), '2 caixinhas fechadas + 60 ml na aberta');
  assert.equal(textoSobrou({ ...creme, fechadas: 0 }), '60 ml na caixinha aberta');
  assert.equal(textoSobrou({ ...creme, fechadas: 0, embalagem: 'pote' }), '60 ml no pote aberto');
  assert.equal(textoSobrou({ ...creme, resto: 0 }), '2 caixinhas fechadas');
  const gasta = (i: ItemEstoque, q: number) => temSobra(i, descontar(i, q, '2026-12-27').item);
  assert.deepEqual(gasta(creme, 100), ['2 caixinhas fechadas + 60 ml na aberta', '1 caixinha fechada + 160 ml na aberta']);
  assert.deepEqual(gasta({ ...creme, fechadas: 0 }, 20), ['60 ml na caixinha aberta', '40 ml']);
  assert.deepEqual(gasta({ ...creme, fechadas: 1, resto: 0 }, 20), ['1 caixinha fechada (200 ml)', '180 ml na caixinha aberta']);
  assert.deepEqual(gasta({ ...creme, fechadas: 0 }, 60), ['60 ml na caixinha aberta', 'nada']);
  assert.deepEqual([[460, false], [461, true]].map(([u]) => quaseAcabando(creme, u as number)), [false, true]);
  assert.equal(quaseAcabando({ ...creme, fechadas: 0, resto: 0 }, 100), false); // acabou, não "quase"
  const oreg = est({ id: 'o', ingrediente: 'orégano', tipo: 'nivel', nivel: 'acabando' });
  assert.equal(quaseAcabando(oreg), true);
  assert.equal(quaseAcabando({ ...oreg, nivel: 'tenho' }), false);
  const r = rec('r', [it(100, 'ml', 'creme de leite'), it(1, 'colher_cha', 'orégano')]);
  assert.deepEqual(usoDaReceita(r, 1, [r], [creme, oreg], M).map((u) => [u.pedido, u.soTempero, u.escolhida]), [['creme de leite', false, 'c'], ['orégano', true, 'o']]);
});

test('"ou" com dois juntos: só vale tendo os dois, e o Fiz desconta cada um', () => {
  const ou = [it(1, 'colher_sopa', 'saquê seco'), it(8, 'colher_cha', 'adoçante', { junto: true })];
  const r = rec('r', [it(1, 'colher_sopa', 'mirin', { alternativas: [it(20, 'ml', 'vinho'), ...ou] })]);
  const saque = est({ id: 's', ingrediente: 'saquê seco', embalagem: 'garrafa', unidade: 'ml', tamanho: 500 });
  const mirin = est({ id: 'm', ingrediente: 'mirin', embalagem: 'garrafa', unidade: 'ml', tamanho: 500 });
  const uso = (e: ItemEstoque[], costume = {}) => usoDaReceita(r, 2, [r], e, MS, S, {}, costume)[0];
  const u = uso([saque, truvia, eri]);
  assert.deepEqual([u.pedido, u.escolhida, u.opcoes[0].nome], ['mirin', 's+t', 'saquê seco + adoçante']);
  assert.deepEqual(partesDe(u.opcoes[0]).map((p) => [p.pedido, p.estoque, Math.round(p.qtd!)]), [['saquê seco', 's', 30], ['adoçante', 't', 24]]);
  assert.equal(uso([saque, truvia, eri], { adocante: 'eritritol' }).escolhida, 's+e');
  assert.equal(uso([saque]), undefined); // falta o adoçante
  assert.equal(uso([mirin, saque, truvia]).escolhida, 'm'); // tendo mirin, é ele
  assert.equal(uso([mirin, saque, truvia], { mirin: 'saque seco + adocante' }).escolhida, 'm');

  const lista = (e: ItemEstoque[], trocas = {}) => comEstoque(listaDeCompras([{ receita: r, fator: 2 }], [r], MS), e, MS, '2026-12-28', S, trocas);
  const l = lista([saque, truvia]).linhas[0];
  assert.deepEqual([l.nome, l.alternativas, l.conjuntos?.map((c) => c.nome)], ['mirin', ['vinho', 'saquê seco + adoçante'], ['saquê seco + adoçante']]);
  const depois = lista([saque, truvia], { mirin: 'saque seco + adocante' });
  assert.deepEqual([depois.linhas.length, depois.emCasa[0].nome, depois.emCasa[0].nota], [0, 'saquê seco + adoçante', 'no lugar de mirin']);
  assert.deepEqual(lista([{ ...saque, fechadas: 0, resto: 20 }, truvia]).linhas[0].conjuntos, undefined); // 20 ml não dão
});
