/*
 * Lê uma receita colada em texto (do Instagram, WhatsApp...) e devolve os campos do formulário.
 * Ex.: "• 400 g de filé de robalo (com ou sem pele)" -> qtd 400, unidade g, obs "com ou sem pele".
 * No modo de preparo, "(400 g)" vira "{filé de robalo}", que a tela troca pela quantidade.
 */
import { marcarIngredientes } from './marcarPassos.ts';
import { grupoSoOpcional, separarOpcional } from './opcional.ts';
import { limpaNome, separaTemperos, soDescritivo } from './nomeIng.ts';
import type { Grupo, Item, Nutricao, Passo, Unidade } from './tipos.ts';
import { extrairDasObs, minutosDe } from './nutricao.ts';
import { norm } from './texto.ts';
import { qtdNum } from './medidas.ts';

export type ReceitaLida = {
  nome: string;
  rendimento: string;
  tempo: string;
  nutricao: Nutricao | null;
  obs: string;
  grupos: Grupo<Item>[];
  passos: Grupo<Passo>[];
};

type Alias = { a: string; cod: string };
type QtdUn = { qtd: string; unidade: string; resto: string; obs: string };

const FRAC_UNI: Record<string, string> = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅙': '1/6', '⅚': '5/6', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
};
const ALIAS_EXTRA: Record<string, string[]> = {
  colher_sopa: ['cs', 'c. sopa', 'c.s.', 'colher sopa', 'colheres sopa', 'colher (sopa)', 'colheres (sopa)'],
  colher_cha: ['cc', 'c. cha', 'c.c.', 'colher cha', 'colheres cha', 'colher (cha)', 'colheres (cha)', 'cch'],
  colher_sobremesa: ['csb', 'colher sobremesa', 'colheres sobremesa'],
  colher_cafe: ['colher cafe', 'colheres cafe'],
  xicara: ['xic', 'xic.', 'xicaras'],
  g: ['gr', 'grama', 'gramas'],
  kg: ['quilo', 'quilos', 'kilo', 'kilos'],
  ml: ['mililitro', 'mililitros'],
  l: ['lt', 'litros'],
  un: ['unid', 'unid.', 'unidade', 'unidades', 'un.'],
  pitada: ['pitadas'],
};
// palavras que, em "5 fatias de bacon", são unidade (vira unidade nova se não existir)
const MEDIDAS_CASEIRAS = ['fatia', 'dente', 'lata', 'pote', 'pacote', 'ramo', 'folha', 'maco', 'punhado', 'posta',
  'tablete', 'envelope', 'caixa', 'copo', 'gota', 'fio', 'pedaco', 'rodela', 'cubo', 'tira', 'vidro', 'sache', 'cabeca', 'talo', 'bandeja'];

function trocaFrac(s: string): string {
  return String(s)
    .replace(/[½⅓⅔¼¾⅛⅙⅚⅜⅝⅞]/g, (c) => ' ' + FRAC_UNI[c])
    .replace(/(\d)\s+(\d\/)/, '$1 $2')
    .trim();
}
export function tiraEmoji(s: string): string {
  return String(s).replace(/^(\d\uFE0F?\u20E3|\u{1F51F})\s*/u, '').replace(/^[^\p{L}\p{N}(]+/u, '').replace(/[^\p{L}\p{N}).!?:]+$/u, '').trim();
}
function singular(w: string): string {
  w = w.toLowerCase();
  if (/oes$/.test(norm(w))) return w.slice(0, -3) + 'ão';
  if (/(r|z|s)es$/.test(w)) return w.slice(0, -2);
  if (/s$/.test(w) && w.length > 3) return w.slice(0, -1);
  return w;
}
function minusc(t: string): string {
  return t.length > 1 && t[1] === t[1].toLowerCase() ? t[0].toLowerCase() + t.slice(1) : t;
}
function aliases(unidades: Unidade[]): Alias[] {
  const l: Alias[] = [];
  for (const u of unidades) {
    let nomes = [u.nome, u.abrev || '', u.codigo.replace(/_/g, ' ')];
    if (/^colher/.test(u.nome)) nomes.push(u.nome.replace(/^colher/, 'colheres'));
    else if (u.nome.length > 2) nomes.push(u.nome + 's');
    nomes = nomes.concat(ALIAS_EXTRA[u.codigo] || []);
    for (const n of nomes) if (n) l.push({ a: norm(n), cod: u.codigo });
  }
  return l.sort((a, b) => b.a.length - a.a.length);
}

/** "1/2 cc" -> {qtd:'1/2', unidade:'colher_cha', resto:''}; "400 g de robalo" -> resto "robalo". */
function parseQtdUn(s: string, als: Alias[], ingrediente: boolean): QtdUn | null {
  // "~100 g" (aproximado) vale 100 g; "1 e 1/2 xícara" vale 1 1/2
  s = trocaFrac(s).replace(/^~\s*/, '').replace(/^(\d+)\s+e\s+(\d+\/\d+)/, '$1 $2');
  const NUM = '(\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?)';
  // faixa: "3-4", "1–1,2", "2 a 3" vira o texto "3-4" (a tela mostra como está)
  const m = s.match(new RegExp('^' + NUM + '(?:\\s*[-–]\\s*|\\s+a\\s+)' + NUM + '\\s*')) ?? s.match(new RegExp('^' + NUM + '\\s*'));
  if (!m) return null;
  const q = m[2] ? m[1].replace(/\s+/g, ' ') + '-' + m[2].replace(/\s+/g, ' ') : m[1].replace(/\s+/g, ' ');
  let resto = s.slice(m[0].length);
  // "¼ de colher de chá de sal": o "de" logo depois do número não faz parte do nome
  const semDe = resto.replace(/^de\s+/i, '');
  if (semDe !== resto && als.some(({ a }) => norm(semDe).startsWith(a + ' ') || norm(semDe) === a)) resto = semDe;
  const n = norm(resto);
  let un = '';
  for (const { a, cod } of als) {
    if (n.startsWith(a) && (n.length === a.length || /[\s.,;:)]/.test(n.charAt(a.length)) || a.endsWith('.'))) {
      un = cod;
      resto = resto.slice(a.length);
      break;
    }
  }
  resto = resto.trim();
  if (!un) {
    const w = resto.match(/^(\S+)(?:\s+de\s+(.+)|$)/i);
    const cand = w ? singular(w[1]) : '';
    if (w && cand && MEDIDAS_CASEIRAS.includes(norm(cand)) && (w[2] || !ingrediente)) {
      un = cand;
      resto = w[2] || '';
    } else if (!ingrediente && w && !w[2]) {
      un = cand;
      resto = '';
    } else un = 'un';
  }
  // "1 pitada pequena de cravo", "2 colheres de sopa cheias de cacau": o tamanho vai para a obs
  let obs = '';
  const adj = resto.match(/^(pequen[oa]s?|grandes?|generos[oa]s?|ras[oa]s?|chei[oa]s?|bem\s+chei[oa]s?)\s+(?=de\s)/i);
  if (adj) {
    obs = adj[1].toLowerCase();
    resto = resto.slice(adj[0].length);
  }
  resto = resto.replace(/^de\s+/i, '').trim();
  return { qtd: q, unidade: un, resto, obs };
}

/** "colher (sopa)", "colheres (de chá)", "col. sopa", "colherzinha de café" -> "colher de sopa"… (antes de tirar os parênteses) */
function normalizaColher(t: string): string {
  return t
    .replace(/\b(x[ií]caras?)\s*(?:\(\s*(?:de\s+)?ch[aá]\s*\)|de\s+ch[aá](?!\p{L}))/giu, '$1')
    .replace(/\b(?:colher(?:es|zinhas?)?|col\.?)\s*\(\s*(?:de\s+)?(sopa|ch[aá]|sobremesa|caf[eé])\s*\)/gi, (m: string, tipo: string) => (/^colheres/i.test(m) ? 'colheres' : 'colher') + ' de ' + tipo)
    .replace(/\b(?:colher(?:es|zinhas?)?|col\.?)\s+(?:de\s+)?(sopa|ch[aá]|sobremesa|caf[eé])(?!\p{L})/giu, (m: string, tipo: string) => (/^colheres/i.test(m) ? 'colheres' : 'colher') + ' de ' + tipo);
}

function parseIngrediente(linha: string, als: Alias[]): Item {
  let t = normalizaColher(trocaFrac(linha));
  const it: Item = { qtd: '', unidade: '', ingrediente: '', obs: '', aGosto: false };
  // "opcional: 1 pitada de noz-moscada" / "opcional para gratinar: 2 cs de muçarela"
  let obsAntes = '';
  const op = t.match(/^(opcional(?:\s+[^:]{1,30})?)\s*:\s*(.+)$/i);
  if (op) {
    obsAntes = op[1].toLowerCase().replace(/^opcional\s+/, 'opcional, ');
    t = op[2];
  }
  // "Adoçante equivalente a 2 colheres de chá de açúcar": a equivalência é obs, não quantidade
  const eq = t.match(/^(\p{L}[^\d]*?)[\s,(]+((?:o\s+)?equivalente\s+a\s+.+?)\)?$/iu);
  if (eq) {
    obsAntes = [obsAntes, eq[2].replace(/^o\s+/i, '')].filter(Boolean).join('; ');
    t = eq[1];
  }
  // "sal: 1/2 colher de chá" / "farinha de amêndoas: 1/2 xícara (50g)" -> "1/2 colher de chá de sal"
  const nq = t.match(/^(\p{L}[^:()]{1,39}?)\s*:\s*(~?\s*\d.*)$/u);
  if (nq) t = nq[2] + ' de ' + nq[1];
  // sugestão: "(s. 1/2 cc)"
  t = t.replace(/\(\s*s(?:ug(?:est[aã]o)?)?\.?:?\s*([^()]*)\)/i, (m, q: string) => {
    const p = parseQtdUn(q, als, false);
    if (p) {
      it.qtd = p.qtd;
      it.unidade = p.unidade;
      return ' ';
    }
    return m;
  });
  const obs: string[] = [];
  const altsParen: string[] = [];
  t = t.replace(/\(([^()]*)\)/g, (_m, o: string) => {
    o = o.trim();
    // "(ou tamari)", "(ou 1/8 cc de gengibre em pó)" são alternativas; "(ou outra para untar)" continua obs
    const a = o.match(/^ou\s+(.+)$/i);
    if (a && !/^(outr[oa]s?|qualquer|similar|parecid[oa])\b/i.test(a[1])) altsParen.push(a[1].trim());
    else obs.push(o);
    return ' ';
  });
  it.obs = [obsAntes, ...obs].filter(Boolean).join('; ');
  // "(opcional)" vira a marcação própria; "sal, opcional" no fim da linha também
  const so = separarOpcional(it.obs);
  if (so.opcional) Object.assign(it, so);
  if (/[\s,;–-]opcional\s*$/i.test(t)) {
    it.opcional = true;
    t = t.replace(/[\s,;–-]+opcional\s*$/i, '');
  }
  if (/(^|\s)a gosto(\s|$|[,.;])/i.test(t)) {
    it.aGosto = true;
    t = t.replace(/(^|\s)a gosto/i, ' ');
  }
  t = t.replace(/\s+/g, ' ').replace(/\s+([,;.])/g, '$1').trim().replace(/[,;.:]$/, '').trim();
  if (!it.aGosto) {
    const p = parseQtdUn(t, als, true);
    if (p) {
      it.qtd = p.qtd;
      it.unidade = p.unidade;
      t = p.resto;
      if (p.obs) it.obs = [p.obs, it.obs].filter(Boolean).join('; ');
    }
  }
  it.ingrediente = minusc(t.replace(/^de\s+/i, '').trim());

  // "gordura de picanha ou gordura de bacon" / "200 ml de creme de leite ou 150 g de iogurte"
  const partes = it.ingrediente.split(/\s+ou\s+/i).concat(altsParen);
  // nome limpo: "alho picado" -> alho (picado); "azeite de oliva para pincelar" -> azeite (para pincelar)
  const principal = limpaNome(partes[0].trim());
  const descr = principal.obs.length && soDescritivo(principal.obs[0].split(', ').pop()!) ? principal.obs : null;
  it.ingrediente = principal.nome;
  const alts: Item[] = [];
  // "ou saquê seco + 1/4 cc de adoçante": os dois juntos no lugar
  const pedacos = partes.slice(1).flatMap((x) => x.split(/\s+\+\s+(?=(?:[\d.,/½¼¾⅓⅔⅛]+\s+)*\p{L})/u).map((parte, n) => ({ parte, junto: n > 0 })));
  for (const { parte, junto } of pedacos) {
    const p = /^\d/.test(parte) ? parseQtdUn(parte, als, true) : null;
    let nome = (p ? p.resto : parte).replace(/^de\s+/i, '').trim();
    // "alho picado ou ralado": o "ralado" é só outro jeito de preparar o mesmo alho
    if (!p && soDescritivo(nome)) {
      if (descr) descr[0] += ' ou ' + nome.toLowerCase();
      else principal.obs.push('ou ' + nome.toLowerCase());
      continue;
    }
    // "páprica doce ou defumada", "mostarda Dijon ou amarela"
    const tipo = principal.nome.match(/^(.+)\s(doce|defumada|picante|dijon|amarela|branca|preta|verde|vermelha|roxa)$/i);
    if (!p && tipo && /^\p{L}+$/u.test(nome)) nome = tipo[1] + ' ' + nome;
    const c = limpaNome(nome);
    alts.push({ qtd: p ? p.qtd : junto ? null : it.qtd, unidade: p ? p.unidade : junto ? '' : it.unidade, ingrediente: minusc(c.nome), obs: c.obs.join('; '), aGosto: it.aGosto, ...(junto && { junto }) });
  }
  it.obs = [...principal.obs, it.obs].filter(Boolean).join('; ');
  if (alts.length) it.alternativas = alts;
  for (const x of [it, ...alts]) tiraFaixa(x);
  return it;
}

/** "400-500 g" não multiplica: fica 400 g com "ou até ¼ a mais" na obs (vale em qualquer porção). */
function tiraFaixa(it: Item) {
  if (typeof it.qtd !== 'string' || !it.qtd.includes('-')) return;
  const [a, b] = it.qtd.split('-');
  const num = (s: string) => s.trim().split(/\s+/).reduce((t, p) => t + (p.includes('/') ? +p.split('/')[0] / +p.split('/')[1] : +p.replace(',', '.')), 0);
  const lo = num(a), hi = num(b);
  if (!(lo > 0 && hi > lo)) return;
  const r = Math.round((hi / lo) * 100) / 100;
  const frase = r === 2 ? 'ou até o dobro' : r === 1.5 ? 'ou até metade a mais' : r === 1.25 ? 'ou até ¼ a mais' : r === 1.33 ? 'ou até ⅓ a mais' : 'ou até ' + Math.round((hi / lo - 1) * 100) + '% a mais';
  it.qtd = a.trim();
  it.obs = [frase, it.obs].filter(Boolean).join('; ');
}

function mesmaQtd(it: Item, p: QtdUn): boolean {
  const a = qtdNum(it.qtd);
  const b = qtdNum(p.qtd);
  return a != null && b != null && Math.abs(a - b) < 1e-6 && norm(it.unidade) === norm(p.unidade);
}

/** "(400 g)" no passo vira "{filé de robalo}" quando bate com a quantidade de um ingrediente. */
function marcarQtds(texto: string, ings: Item[], als: Alias[]): string {
  return texto.replace(/\(\s*(s\.\s*)?([^()]+?)\s*\)/gi, (m, _s, dentro: string, pos: number) => {
    const partes = dentro.split(',');
    const q = partes.shift()!;
    const extra = partes.join(',').trim();
    const p = parseQtdUn(q, als, false);
    if (!p || p.resto) return m;
    const cands = ings.filter((it) => mesmaQtd(it, p));
    if (!cands.length) return m;
    // Vários ingredientes com a mesma quantidade (ex.: três de 1 cs): vale o citado mais perto do parêntese.
    const antes = norm(texto.slice(Math.max(0, pos - 60), pos));
    let it = cands[0];
    let melhor = -1;
    for (const c of cands) {
      for (const w of norm(c.ingrediente).split(/[\s\-/]+/)) {
        if (w.length <= 2 || w === 'de' || w === 'com') continue;
        const i = antes.lastIndexOf(w);
        if (i > melhor) {
          melhor = i;
          it = c;
        }
      }
    }
    return '{' + it.ingrediente + (extra ? ', ' + extra : '') + '}';
  });
}

// seções que são observação, não ingrediente nem passo ("Dicas:", "Sugestões de uso", "Variações", "Substituições")
const NOTAS_TITULO = /^(dicas?|dicas? (extras?|gerais|importantes?|para .{1,25})|sugest(ao|oes)( de .{1,25})?|variac(ao|oes)|notas?|observac(ao|oes)|(possiveis )?substituic(ao|oes)( .{1,25})?|armazenamento|conservacao|como armazenar|ajustes?( opcionais| finais)?)\s*:?$/;
// fecho de conversa do assistente que gerou a receita ("Se quiser, te digo como fazer…"): sai
const CONVERSA = /^(se quiser,? (eu )?(te |posso )|quer que eu |posso te |se precisar,? (e so |me )|me (diz|fala|avisa) se )/;
const NUTRI_TITULO = /^(informac(ao|oes)|valor(es)?|tabela|info)\s+(nutricion|energetic)|^macros?\b|^(por porcao|cada porcao)\s*:?$/;
const NUTRI_LINHA = /^(calorias|kcal|energia|valor energetico|proteinas?|carboidratos?( liquidos| totais)?|carbs?( liquidos)?|net carbs|gorduras?( totais| saturadas)?|fibras?( alimentares)?|sodio|acucar(es)?|colesterol)\s*[:=~≈–-]|\b\d+\s*kcal\b/;

/**
 * Um texto com várias receitas seguidas (título, Ingredientes, Modo de preparo; outro título, Ingredientes...)
 * vira um pedaço por receita. Uma receita nova começa num "Ingredientes:" (sem "do recheio" etc.) que vem
 * depois de um modo de preparo e tem logo antes um título: linhas curtas, sem marcador e sem ponto final.
 */
export function separarReceitas(texto: string): string[] {
  const ls = texto.replace(/\r/g, '').replace(/\u2028/g, '\n').split('\n');
  const marc = (l: string) => /^([•\-*·▪◦●–]|\d+[.)](?=\s))/.test(l.trim());
  const cabIng = (l: string) => {
    const n = norm(tiraEmoji(l.trim()));
    return !marc(l) && /^ingredientes?\b/.test(n) && !/^ingredientes?\s+(d[oae]s?|para)\s/.test(n.replace(/\([^)]*\)/g, ''));
  };
  const cabPrep = (l: string) => !marc(l) && /^(modo de preparo|preparo|modo de fazer|como fazer|como preparar|passo a passo|instrucoes)\b/.test(norm(tiraEmoji(l.trim())));
  const cortes = [0];
  let preparo = false;
  for (let i = 0; i < ls.length; i++) {
    if (cabPrep(ls[i])) preparo = true;
    if (!cabIng(ls[i])) continue;
    if (preparo) {
      // sobe pelas linhas em branco e depois pelo título (até 3 linhas)
      let j = i - 1;
      while (j > cortes[cortes.length - 1] && !ls[j].trim()) j--;
      let ini = j + 1;
      while (j > cortes[cortes.length - 1] && ls[j].trim() && i - j <= 6 && !marc(ls[j]) && ls[j].trim().length <= 100 && !/[.!?:…]$/.test(ls[j].trim())) {
        ini = j;
        j--;
      }
      // o título precisa estar separado do último passo por uma linha em branco
      if (ini <= i - 1 && ls[ini].trim() && (ini === 0 || !ls[ini - 1].trim())) cortes.push(ini);
    }
    preparo = false;
  }
  return cortes.map((c, k) => ls.slice(c, cortes[k + 1] ?? ls.length).join('\n').trim()).filter(Boolean);
}

export function parseReceita(texto: string, unidades: Unidade[]): ReceitaLida {
  const als = aliases(unidades);
  const r: ReceitaLida = { nome: '', rendimento: '', tempo: '', nutricao: null, obs: '', grupos: [], passos: [] };
  let sec: 'topo' | 'ing' | 'prep' = 'topo';
  let g: Grupo<Item> | null = null;
  let p: Grupo<Passo> | null = null;
  let passo: Passo | null = null;
  let passoMarcado = false; // passo que começou com • ou "1." : linhas sem marcador são continuação dele
  const notas: string[] = [];
  let nota = false;
  let rendProx = false; // "Rendimento:" sozinho na linha: o valor vem na próxima
  let tempoProx = false; // idem para "Tempo"
  // "15 minutos, mais o tempo de esfriar": o campo fica 15 e a frase inteira vai para as observações
  const lerTempo = (txt: string) => {
    const t = minutosDe(txt);
    if (t.min) r.tempo = String(t.min);
    if (!t.min || t.parcial || /esfri|gelad|descans|marin|mais|\+/i.test(txt)) notas.push('Tempo: ' + txt);
  };
  let nutri = false; // dentro de "Informação nutricional" ou "Dicas": tudo vai para as observações
  let vazia = false; // a linha anterior estava em branco

  for (const bruta of texto.replace(/\r/g, '').replace(/\u2028/g, '\n').replace(/[ \t]+•[ \t]+/g, '\n• ').split('\n')) {
    const l = bruta.trim();
    const antesVazia = vazia;
    vazia = !l;
    if (!l || /^[⸻—–_\-=~*·•.\s]+$/.test(l)) continue;
    const marcador = /^([•\-*·▪◦●–]|\d+[.)](?=\s))/.test(l);
    const limpa = tiraEmoji(l.replace(/^([•\-*·▪◦●–]|\d+[.)](?=\s))\s*/, ''));
    const n = norm(limpa);
    if (!limpa) continue;
    if (!marcador && CONVERSA.test(n)) continue;
    // tabela nutricional ("Informação nutricional (por porção):", "Macros:") não é ingrediente nem passo
    if (!marcador && (NUTRI_TITULO.test(n) || NOTAS_TITULO.test(n))) {
      nutri = true;
      notas.push(limpa.replace(/:$/, '') + ':');
      continue;
    }
    if (!marcador && /^ingredientes?\b/.test(n)) {
      nutri = false;
      sec = 'ing';
      g = null;
      const rm = limpa.match(/\(([^)]*)\)/);
      if (rm) r.rendimento = rm[1].trim();
      // "Ingredientes do recheio:" -> grupo "Recheio"
      const gm = limpa.replace(/\([^)]*\)/g, '').match(/^ingredientes?\s+(?:d[oae]s?|para(?:\s+[oa]s?)?)\s+(.+?)\s*:?$/i);
      if (gm) {
        g = { nome: gm[1].charAt(0).toUpperCase() + gm[1].slice(1), itens: [] };
        r.grupos.push(g);
      }
      continue;
    }
    if (!marcador && /^(modo de preparo|preparo|modo de fazer|como fazer|como preparar|passo a passo|instrucoes|instructions)\b/.test(n)) {
      nutri = false;
      sec = 'prep';
      p = null;
      passo = null;
      nota = false;
      continue;
    }
    if (sec === 'topo') {
      const rm = limpa.match(/^(rendimento|rende|serve|porções|porcoes)\s*:?\s*(.*)$/i);
      if (r.nome && rm) {
        if (rm[2]) r.rendimento = rm[2].trim();
        else rendProx = true;
        continue;
      }
      const tm = limpa.match(/^tempo(?:\s+(?:de\s+preparo|total))?\s*:?\s*(.*)$/i);
      if (r.nome && tm) {
        if (tm[1]) lerTempo(tm[1]);
        else tempoProx = true;
        continue;
      }
      if (tempoProx) {
        tempoProx = false;
        if (minutosDe(limpa).min) {
          lerTempo(limpa);
          continue;
        }
      }
      if (rendProx) {
        r.rendimento = limpa;
        rendProx = false;
        continue;
      }
      if (!r.nome) {
        const tm = limpa.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
        if (tm && tm[1]) {
          r.nome = tm[1];
          notas.push(tm[2]);
        } else r.nome = limpa;
      } else notas.push(limpa);
      continue;
    }
    if (nutri || NUTRI_LINHA.test(n)) {
      notas.push(limpa);
      continue;
    }
    if (sec === 'ing') {
      if (/:$/.test(limpa) && (!marcador || !/^\d|^[½⅓⅔¼¾⅛]/.test(limpa))) {
        g = { nome: limpa.replace(/:$/, '').trim(), itens: [] };
        r.grupos.push(g);
        continue;
      }
      if (!g) {
        g = { nome: '', itens: [] };
        r.grupos.push(g);
      }
      const it = parseIngrediente(limpa, als);
      // "sal, pimenta-do-reino e páprica a gosto" vira uma linha para cada
      const lista = !it.qtd && !it.alternativas?.length ? separaTemperos(it.ingrediente) : null;
      if (lista) for (const nome of lista) g.itens.push({ ...it, ingrediente: nome });
      else g.itens.push(it);
      continue;
    }
    if (/^👉/u.test(l) || nota) {
      nota = true;
      notas.push(limpa);
      continue;
    }
    // título de etapa: "Montagem:" ou, depois de uma linha em branco, uma linha curta sem ponto final ("Tempo e temperatura")
    // "1. Prepare a massa:" numerado também é título de etapa, não passo
    if ((!marcador && limpa.length < 40 && (/:$/.test(limpa) || (antesVazia && !/[.!?…)]$/.test(limpa) && !/\d/.test(limpa)))) || (marcador && limpa.length <= 70 && /:$/.test(limpa))) {
      p = { nome: limpa.replace(/:$/, '').trim(), itens: [] };
      r.passos.push(p);
      passo = null;
      passoMarcado = false;
      continue;
    }
    if (!p) {
      p = { nome: '', itens: [] };
      r.passos.push(p);
    }
    // parágrafo solto depois de uma linha em branco, após passos numerados: é dica, vai para as observações
    if (!marcador && antesVazia && passoMarcado && passo && /[.!?…)]$/.test(passo.passo)) {
      notas.push(limpa);
      continue;
    }
    // linha nova = passo novo; só junta com a anterior se ela parou no meio da frase (texto quebrado)
    if (marcador || !passo || (!passoMarcado && /[.!?:…)]$/.test(passo.passo))) {
      passo = { passo: limpa };
      passoMarcado = marcador;
      p.itens.push(passo);
    } else passo.passo += ' ' + limpa;
  }

  // tempo de preparo e tabela nutricional têm campos próprios
  const ex = extrairDasObs(notas.join('\n'), r.tempo);
  r.obs = ex.obs;
  r.tempo = ex.tempo;
  r.nutricao = ex.nutricao;
  // grupo "Opcionais": os itens voltam para o grupo de cima, já marcados como opcionais
  for (let k = r.grupos.length - 1; k >= 0; k--) {
    const gr = r.grupos[k];
    if (!grupoSoOpcional(gr.nome ?? '')) continue;
    for (const it of gr.itens) it.opcional = true;
    if (k > 0) {
      r.grupos[k - 1].itens.push(...gr.itens);
      r.grupos.splice(k, 1);
    } else gr.nome = '';
  }
  const ings = r.grupos.flatMap((gr) => gr.itens);
  for (const gr of r.passos) for (const ps of gr.itens) ps.passo = marcarQtds(ps.passo, ings, als);
  // e a quantidade depois do nome do ingrediente no passo ("bata os ovos" -> "bata os ovos {ovo}")
  const lista = r.passos.flatMap((gr) => gr.itens.map((ps) => ({ grupo: gr.nome ?? '', ps })));
  const marcados = marcarIngredientes(
    lista.map((x) => ({ grupo: x.grupo, passo: x.ps.passo })),
    r.grupos.flatMap((gr) => gr.itens.filter((it) => !it.aGosto).map((it) => ({ ingrediente: it.ingrediente, qtd: it.qtd, grupo: gr.nome ?? '' }))),
  );
  lista.forEach((x, k) => (x.ps.passo = marcados[k]));
  return r;
}

/** Texto comparável: sem acento, hífen vira espaço ("Couve-Flor" = "couve flor"). */
const chaveNome = (s: string) => ' ' + norm(s).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';

/**
 * Receita que já existe no caderno dentro do texto colado: um grupo de ingredientes com o nome dela
 * ("Arroz de couve-flor temperado com:") vira ligação. O grupo sai (e o grupo do preparo com o mesmo nome),
 * e o ingrediente que usa essa receita ("1/2 xícara de arroz de couve-flor já temperado") fica ligado a ela.
 * Devolve os nomes das receitas ligadas.
 */
export function ligarReceitas(r: ReceitaLida, receitas: { id: string; nome: string }[]): string[] {
  const achar = (texto: string) => {
    const k = chaveNome(texto);
    let melhor: { id: string; nome: string } | undefined;
    for (const x of receitas) {
      const n = chaveNome(x.nome);
      if (n.trim().split(' ').length < 2 || !k.includes(n)) continue;
      if (!melhor || n.length > chaveNome(melhor.nome).length) melhor = x;
    }
    return melhor;
  };
  const ligadas: { id: string; nome: string }[] = [];
  for (const g of [...r.grupos]) {
    const x = g.nome ? achar(g.nome) : undefined;
    if (!x) continue;
    const resto = r.grupos.filter((o) => o !== g);
    const usa = resto.flatMap((o) => o.itens).filter((it) => achar(it.ingrediente)?.id === x.id);
    if (usa.length) {
      for (const it of usa) it.receita = x.id;
      r.grupos = resto;
    } else {
      // ninguém usa pelo nome: o grupo vira um ingrediente só, ligado à receita
      g.itens = [{ qtd: '', unidade: '', ingrediente: norm(x.nome) === norm(g.nome) ? x.nome.toLowerCase() : g.nome.replace(/\s+(com|de)$/i, '').toLowerCase(), obs: '', aGosto: false, receita: x.id }];
      g.nome = '';
    }
    r.passos = r.passos.filter((p) => !(p.nome && achar(p.nome)?.id === x.id));
    ligadas.push(x);
  }
  return [...new Set(ligadas.map((x) => x.nome))];
}
