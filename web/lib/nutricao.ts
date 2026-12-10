import type { Nutricao } from './tipos.ts';

/** Campos numéricos da nutrição, na ordem em que aparecem (gramas, exceto kcal). */
export const CAMPOS_NUTRI: { k: Exclude<keyof Nutricao, 'porcao'>; curto: string; nome: string; un: string }[] = [
  { k: 'kcal', curto: 'kcal', nome: 'Calorias', un: 'kcal' },
  { k: 'carbo_liq', curto: 'carb. líq.', nome: 'Carboidratos líquidos', un: 'g' },
  { k: 'carbo', curto: 'carb.', nome: 'Carboidratos totais', un: 'g' },
  { k: 'proteina', curto: 'prot.', nome: 'Proteínas', un: 'g' },
  { k: 'gordura', curto: 'gord.', nome: 'Gorduras', un: 'g' },
  { k: 'fibra', curto: 'fibras', nome: 'Fibras', un: 'g' },
];

export function temNutricao(n: Nutricao | null | undefined): n is Nutricao {
  return !!n && CAMPOS_NUTRI.some((c) => n[c.k] != null);
}

const CAB = /^(valor(es)?\s+nutricion\w*|conte[úu]do\s+nutricional|informa[çc](ão|ões|ao|oes)\s+nutricion\w*|tabela\s+nutricional|(notas|estimativa)\s+nutricion\w*|macros)\b/i;
const NUTRI = /^(calorias|kcal|prote[íi]nas?|gorduras?(\s+totais)?|carboidratos?(\s+(totais|l[íi]quidos))?|carbs?(\s+l[íi]quidos)?|fibras?)(?:\s*:\s*|\t+\s*)(.+)$/i; // "Calorias: ~150 kcal" ou "Calorias<tab>~150 kcal"
const TEMPO = /^tempo\s+(de\s+preparo|de\s+prepara[çc][ãa]o|total|de\s+cozimento|de\s+forno)\s*:?\**\s*:?\s*(.+)$/i;

/** "~2,5g" -> 2.5; "70-80 kcal" -> 75 (média). */
function numero(s: string): number | null {
  const m = s.replace(/~|≈|aprox\.?/gi, '').match(/(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|a)\s*(\d+(?:[.,]\d+)?))?/);
  if (!m) return null;
  const a = parseFloat(m[1].replace(',', '.'));
  const b = m[2] ? parseFloat(m[2].replace(',', '.')) : a;
  return Math.round(((a + b) / 2) * 10) / 10;
}

function campo(nome: string): Exclude<keyof Nutricao, 'porcao'> {
  const n = nome.toLowerCase();
  if (/^(calorias|kcal)/.test(n)) return 'kcal';
  if (/^prote/.test(n)) return 'proteina';
  if (/^gordura/.test(n)) return 'gordura';
  if (/^fibra/.test(n)) return 'fibra';
  if (/l[íi]quido/.test(n)) return 'carbo_liq';
  return 'carbo';
}

/** "Valor Nutricional Aproximado (por porção - 1/4 da receita):" -> "por porção (1/4 da receita)". */
function porcao(cab: string): string {
  let s = cab.replace(CAB, '').replace(/:\s*$/, '').trim();
  s = s.replace(/\b(aproximad|estimad)\w*/gi, '').replace(/\(\s+/g, '(').replace(/\s+/g, ' ').trim();
  if (/^\([^()]*\)$/.test(s)) s = s.slice(1, -1).trim(); // tudo entre parênteses: tira
  s = s.replace(/^[-–,\s]+|[-–,\s]+$/g, '').replace(/\s+-\s+/, ' (');
  if (s.includes(' (') && !s.includes(')')) s += ')';
  s = s.toLowerCase();
  if (!s) return 'por porção';
  if (/^porção:\s*/.test(s)) return 'por ' + s.replace(/^porção:\s*/, '');
  if (/^porç/.test(s)) return 'por ' + s;
  if (!/^por\b/.test(s)) return 'por porção (' + s + ')';
  return s;
}

/**
 * Minutos de uma linha de tempo: soma as partes ("15 min + 25 min"), pega o maior de alternativas ("5 min / 8 min")
 * e o fim das faixas. Espera na geladeira ou no freezer não conta (parcial = a linha fica nas observações).
 */
export function minutosDe(s: string): { min: number; parcial: boolean } {
  let maior = 0;
  let parcial = false;
  for (const alt of s.split(/\s\/\s|\sou\s/)) {
    let soma = 0;
    for (const parte of alt.split(/\+|\(mais\s/)) {
      if (/geladeira|congel|freezer|resfri|gelar/i.test(parte)) { parcial = true; continue; }
      for (const m of parte.matchAll(/(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|a)\s*(\d+(?:[.,]\d+)?))?\s*(h\b|horas?|min\b|minutos?)/gi)) {
        const v = parseFloat((m[2] ?? m[1]).replace(',', '.'));
        soma += /^h/i.test(m[3]) ? v * 60 : v;
      }
    }
    maior = Math.max(maior, soma);
  }
  return { min: Math.round(maior), parcial };
}

const semMarca = (l: string) => l.replace(/^[\s\-•*–]+/, '').replace(/\*\*/g, '').trim();

/**
 * Tira das observações o tempo de preparo e a tabela nutricional, que têm campos próprios.
 * Só tira o tempo quando a receita ainda não tem (tempoAtual vazio).
 */
export function extrairDasObs(obs: string, tempoAtual = ''): { obs: string; tempo: string; nutricao: Nutricao | null } {
  const linhas = obs.split('\n');
  const fica: string[] = [];
  let nutri: Nutricao | null = null;
  let total: number | null = null;
  let soma = 0;
  for (let i = 0; i < linhas.length; i++) {
    const l = semMarca(linhas[i]);
    const t = !tempoAtual && l.match(TEMPO);
    if (t) {
      const { min: m, parcial } = minutosDe(t[2]);
      if (m) {
        if (/total/i.test(t[1])) total = m;
        else soma += m;
        if (!parcial) continue;
      }
    }
    // tabela: um título ("Valor nutricional (por muffin):") e/ou linhas "Calorias: ~150 kcal" seguidas
    const ehCab = CAB.test(l) && l.length < 120;
    const ehNutri = (x: string) => { const m = semMarca(x).match(NUTRI); return !!m && numero(m[6]) != null; };
    if (ehCab || (ehNutri(linhas[i]) && i + 1 < linhas.length && ehNutri(linhas[i + 1]))) {
      const n: Nutricao = { porcao: ehCab ? porcao(l) : 'por porção' };
      let j = ehCab ? i + 1 : i;
      for (; j < linhas.length && ehNutri(linhas[j]); j++) {
        const m = semMarca(linhas[j]).match(NUTRI)!;
        const k = campo(m[1]);
        if (n[k] == null) n[k] = numero(m[6])!;
        const liq = m[6].match(/l[íi]quidos?\s*:?\s*~?\s*(\d+(?:[.,]\d+)?)/i); // "~2g (Líquidos: 1,5g)"
        if (k === 'carbo' && liq && n.carbo_liq == null) n.carbo_liq = numero(liq[1])!;
      }
      const chaves = CAMPOS_NUTRI.filter((c) => n[c.k] != null).map((c) => c.k);
      if (!nutri) {
        // título sem valores embaixo só sai se estiver sozinho (fim do texto ou linha em branco depois)
        if (temNutricao(n) || (ehCab && !linhas[j]?.trim())) {
          if (temNutricao(n)) nutri = n;
          i = j - 1;
          continue;
        }
      } else if (!chaves.some((k) => nutri![k] != null)) {
        // outra parte da mesma tabela (ex.: calorias no começo, carboidratos depois do título)
        Object.assign(nutri, { ...n, porcao: ehCab && nutri.porcao === 'por porção' ? n.porcao : nutri.porcao });
        i = j - 1;
        continue;
      }
    }
    fica.push(linhas[i]);
  }
  const min = total ?? soma;
  return {
    obs: fica.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
    tempo: min ? String(min) : tempoAtual,
    nutricao: nutri,
  };
}
