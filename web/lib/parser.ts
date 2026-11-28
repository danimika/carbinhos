/*
 * Lê uma receita colada em texto (do Instagram, WhatsApp...) e devolve os campos do formulário.
 * Ex.: "• 400 g de filé de robalo (com ou sem pele)" -> qtd 400, unidade g, obs "com ou sem pele".
 * No modo de preparo, "(400 g)" vira "{filé de robalo}", que a tela troca pela quantidade.
 */
import type { Grupo, Item, Passo, Unidade } from './tipos.ts';
import { norm } from './texto.ts';
import { qtdNum } from './medidas.ts';

export type ReceitaLida = {
  nome: string;
  rendimento: string;
  obs: string;
  grupos: Grupo<Item>[];
  passos: Grupo<Passo>[];
};

type Alias = { a: string; cod: string };
type QtdUn = { qtd: string; unidade: string; resto: string };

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
  s = trocaFrac(s);
  const m = s.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)\s*/);
  if (!m) return null;
  const q = m[1].replace(/\s+/g, ' ');
  let resto = s.slice(m[0].length);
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
  resto = resto.replace(/^de\s+/i, '').trim();
  return { qtd: q, unidade: un, resto };
}

function parseIngrediente(linha: string, als: Alias[]): Item {
  let t = trocaFrac(linha);
  const it: Item = { qtd: '', unidade: '', ingrediente: '', obs: '', aGosto: false };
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
  it.obs = obs.join('; ');
  if (/(^|\s)a gosto(\s|$|[,.;])/i.test(t)) {
    it.aGosto = true;
    t = t.replace(/(^|\s)a gosto/i, ' ');
  }
  t = t.replace(/\s+/g, ' ').trim().replace(/[,;.:]$/, '').trim();
  if (!it.aGosto) {
    const p = parseQtdUn(t, als, true);
    if (p) {
      it.qtd = p.qtd;
      it.unidade = p.unidade;
      t = p.resto;
    }
  }
  it.ingrediente = minusc(t.replace(/^de\s+/i, '').trim());

  // "gordura de picanha ou gordura de bacon" / "200 ml de creme de leite ou 150 g de iogurte"
  const partes = it.ingrediente.split(/\s+ou\s+/i).concat(altsParen);
  if (partes.length > 1) {
    it.ingrediente = partes[0].trim();
    it.alternativas = partes.slice(1).map((parte) => {
      const p = /^\d/.test(parte) ? parseQtdUn(parte, als, true) : null;
      const nome = minusc((p ? p.resto : parte).replace(/^de\s+/i, '').trim());
      return { qtd: p ? p.qtd : it.qtd, unidade: p ? p.unidade : it.unidade, ingrediente: nome, obs: '', aGosto: it.aGosto };
    });
  }
  return it;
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

export function parseReceita(texto: string, unidades: Unidade[]): ReceitaLida {
  const als = aliases(unidades);
  const r: ReceitaLida = { nome: '', rendimento: '', obs: '', grupos: [], passos: [] };
  let sec: 'topo' | 'ing' | 'prep' = 'topo';
  let g: Grupo<Item> | null = null;
  let p: Grupo<Passo> | null = null;
  let passo: Passo | null = null;
  let passoMarcado = false; // passo que começou com • ou "1." : linhas sem marcador são continuação dele
  const notas: string[] = [];
  let nota = false;

  for (const bruta of texto.replace(/\r/g, '').split('\n')) {
    const l = bruta.trim();
    if (!l || /^[⸻—–_\-=~*·•.\s]+$/.test(l)) continue;
    const marcador = /^([•\-*·▪◦●–]|\d+[.)](?=\s))/.test(l);
    const limpa = tiraEmoji(l.replace(/^([•\-*·▪◦●–]|\d+[.)](?=\s))\s*/, ''));
    const n = norm(limpa);
    if (!limpa) continue;
    if (!marcador && /^ingredientes?\b/.test(n)) {
      sec = 'ing';
      g = null;
      const rm = limpa.match(/\(([^)]*)\)/);
      if (rm) r.rendimento = rm[1].trim();
      continue;
    }
    if (!marcador && /^(modo de preparo|preparo|modo de fazer|como fazer)\b/.test(n)) {
      sec = 'prep';
      p = null;
      passo = null;
      nota = false;
      continue;
    }
    if (sec === 'topo') {
      if (!r.nome) {
        const tm = limpa.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
        if (tm && tm[1]) {
          r.nome = tm[1];
          notas.push(tm[2]);
        } else r.nome = limpa;
      } else notas.push(limpa);
      continue;
    }
    if (sec === 'ing') {
      if (!marcador && /:$/.test(limpa)) {
        g = { nome: limpa.replace(/:$/, '').trim(), itens: [] };
        r.grupos.push(g);
        continue;
      }
      if (!g) {
        g = { nome: '', itens: [] };
        r.grupos.push(g);
      }
      g.itens.push(parseIngrediente(limpa, als));
      continue;
    }
    if (/^👉/u.test(l) || nota) {
      nota = true;
      notas.push(limpa);
      continue;
    }
    if (!marcador && /:$/.test(limpa) && limpa.length < 40) {
      p = { nome: limpa.replace(/:$/, '').trim(), itens: [] };
      r.passos.push(p);
      passo = null;
      continue;
    }
    if (!p) {
      p = { nome: '', itens: [] };
      r.passos.push(p);
    }
    // linha nova = passo novo; só junta com a anterior se ela parou no meio da frase (texto quebrado)
    if (marcador || !passo || (!passoMarcado && /[.!?:…)]$/.test(passo.passo))) {
      passo = { passo: limpa };
      passoMarcado = marcador;
      p.itens.push(passo);
    } else passo.passo += ' ' + limpa;
  }

  r.obs = notas.join('\n');
  const ings = r.grupos.flatMap((gr) => gr.itens);
  for (const gr of r.passos) for (const ps of gr.itens) ps.passo = marcarQtds(ps.passo, ings, als);
  return r;
}
