/**
 * Nome "limpo" de ingrediente: o que é preparo, tamanho ou uso vira observação.
 * "2 dentes de alho picados" -> alho (picados); "azeite de oliva para pincelar" -> azeite (para pincelar);
 * "cebolas médias, fatiadas" -> cebola (médias, fatiadas); "cacau em pó 100%" -> cacau em pó.
 */

// Jeitos de preparar, tamanho, estado: saem do fim do nome (um de cada vez, de trás pra frente)
const DESCRITIVOS = [
  '(bem |finamente |grosseiramente )?picad[oa]s?',
  'ralad[oa]s?( (bem )?fin[oa]s?| grosso)?',
  '(levemente )?amassad[oa]s?',
  'triturad[oa]s?',
  'fatiad[oa]s?( fin[oa]s?)?',
  'laminad[oa]s?',
  'espremid[oa]s?',
  'derretid[oa]s?( e (resfriad[oa]s?|morn[oa]s?))?',
  'amolecid[oa]s?',
  'em temperatura ambiente',
  'peneirad[oa]s?',
  '(cozid[oa]s? )?(e )?(bem )?desfiad[oa]s?',
  '(já )?cozid[oa]s?',
  'reidratad[oa]s?',
  'lavad[oa]s?',
  '(bem )?escorrid[oa]s?',
  '(bem )?gelad[oa]s?',
  'esfarelad[oa]s?',
  'filtrad[oa]s?',
  'morn[oa]s?',
  'quente',
  'sem tempero',
  'light',
  'tahiti',
  'desossad[oa]s?',
  'extra',
  'sem sabor',
  'frit[oa]s?( e picad[oa]s?)?',
  'batid[oa]s?( em neve| em ponto de chantilly)?',
  'em neve',
  'em (cubos|cubinhos|tiras|fatias|rodelas|floretes|anéis|bifinhos|pedaços)( (finos|finas|grandes|médios|pequenos|pequenas|médias|grossas|grossos))?',
  'cortad[oa]s? .+',
  'descascad[oa]s?( .+)?',
  '(sem|com) (casca|concha|pele)',
  'limp[oa]s?( e sec[oa]s?)?',
  'grandes?',
  'médi[oa]s?',
  'pequen[oa]s?',
  'fresc[oa]s?',
  '(bem )?sec[oa]s?',
  'desidratad[oa]s?',
  'torrad[oa]s?',
  'tostad[oa]s?',
  'congelad[oa]s?',
  '(bem |super )?fin[oa]s?',
  'extra virgem',
  'de caixinha',
  'sem lactose',
  'sem açúcar',
  'sem (adição|adicão) de açúcar',
  'sem sal',
  'integral',
  'moída na hora',
  'in natura',
  'já (temperad[oa]|triturad[oa])',
  'refogad[oa]',
  'caseir[oa]',
  '(em )?spray',
  'opcional',
];
const DESC = new RegExp('^(.+?)(?:,\\s*|\\s+)(' + DESCRITIVOS.join('|') + ')$', 'i');

// Nomes que já são o ingrediente (o "descritivo" faz parte do nome)
const MANTER = /^(creme de leite fresco|coco ralado|coco seco ralado|ervas finas|queijo ralado|carne moída|frango moído|torresmo moído|cebola roxa|páprica (doce|defumada|picante)|açúcar mascavo|gordura de bacon|arroz de couve-flor)$/i;

// Grafias e sinônimos: [nome já sem descritivos] -> nome certo
const SINONIMOS: [RegExp, string][] = [
  [/^allulose$/i, 'alulose'],
  [/^(raspas do|raspinhas de) limão$/i, 'raspas de limão'],
  [/^requeijão cremoso$/i, 'requeijão'],
  [/^sal e pimenta do reino$/i, 'sal e pimenta-do-reino'],
  [/^coco seco ralado$/i, 'coco ralado'],
  [/^cebolinha verde$/i, 'cebolinha'],
  [/^sobrecoxa$/i, 'sobrecoxa de frango'],
  [/^folhas de nori$/i, 'nori'],
  [/^xylitol$/i, 'xilitol'],
  [/^l?adoçante$/i, 'adoçante'],
  [/^eritritol( com monk ?fruit)?$/i, 'adoçante'],
  [/^lakanto( granulado)?$/i, 'adoçante'],
  [/^adoçante (culinário|em pó|granulado|forno e fogão)$/i, 'adoçante'],
  [/^(xilitol|xylitol|monk ?fruit|st[eé]via|estévia|truvia|outro adoçante( low ?carb)?)$/i, 'adoçante'],
  [/^agar agar$/i, 'agar-agar'],
  [/^caldo dashi$/i, 'dashi'],
  [/^cogumelos? shiitake$/i, 'shiitake'],
  [/^algas? wakame$/i, 'wakame'],
  [/^noz-moscada em pó$/i, 'noz-moscada'],
  [/^psyllium em pó$/i, 'psyllium'],
  [/^gelatina( em pó)?( incolor| sem sabor)?$/i, 'gelatina incolor'],
  [/^água suficiente$/i, 'água'],
  [/^alho granulado$/i, 'alho em pó'],
  [/^cebola granulada$/i, 'cebola em pó'],
  [/^cacau( em pó)?( 100\s*%?)?$/i, 'cacau em pó'],
  [/^(queijo )?(mu[çs]s?arela|mozzarella)$/i, 'muçarela'],
  [/^(queijo )?parmes[aã]o$/i, 'parmesão'],
  [/^cheddar$/i, 'queijo cheddar'],
  [/^canastra$/i, 'queijo canastra'],
  [/^prato$/i, 'queijo prato'],
  [/^ghee$/i, 'manteiga ghee'],
  [/^fermento( em pó| químico( em pó)?)?$/i, 'fermento químico'],
  [/^ovos?$/i, 'ovo'],
  [/^claras?( de ovos?)?$/i, 'clara'],
  [/^gemas?( de ovos?)?$/i, 'gema'],
  [/^azeite( de oliva)?$/i, 'azeite'],
  [/^(molho )?shoyu$/i, 'shoyu'],
  [/^psyllium husk$/i, 'psyllium'],
  [/^cúrcuma em pó$/i, 'cúrcuma'],
  [/^fígado de boi$/i, 'fígado bovino'],
  [/^(asas|asinhas) de frango$/i, 'asa de frango'],
  [/^filés? de saint peter$/i, 'filé de Saint Peter'],
  [/^(chocolate \d+(?:-\d+)?%) cacau$/i, '$1'],
  [/^óleo de gergelim (torrado|tostado)$/i, 'óleo de gergelim'],
  [/^pimenta-do-reino moída$/i, 'pimenta-do-reino'],
  [/^pimenta do reino$/i, 'pimenta-do-reino'],
  [/^manjericão desidratado$/i, 'manjericão'],
  [/^sementes de gergelim$/i, 'gergelim'],
  [/^tempero cajun$/i, 'tempero Cajun'],
  [/^mostarda dijon$/i, 'mostarda Dijon'],
  [/^(cenoura|cebola|morango|mirtilo|macadâmia|pecã|cogumelo|sardinha|salsicha|sobrecoxa|coxa|lula|tomate|pepino|aspargo|avelã|amêndoa)s((?: de .*)?)$/i, '$1$2'],
  [/^(mexilh|camar|lim)ões$/i, '$1ão'],
  [/^vôngoles$/i, 'vôngole'],
  [/^filés( de .*)$/i, 'filé$1'],
];

// Começo que é jeito de medir: "bem cheias de cacau", "rasas de requeijão", "algumas gotas de baunilha"
const PREFIXO = /^(bem cheias?|cheias?|niveladas?|rasas?|generosas?|um fio|(?:algumas )?(?:gotas|gotinhas)(?= de (?:extrato|essência|água|corante))|uma pitada|pitadinha|pitada)\s+de\s+(.+)$/i;

// Marcas e nomes próprios ficam com maiúscula; o resto vai pra minúscula
const PROPRIOS = /\b(saint peter|dijon|cajun|blue calm|monterrey jack|alfredo|pomarola|peg pig|br spices|isopure|infusions|puravida|fanta|diet|truvia)\b/gi;
const PROPRIOS_CERTO: Record<string, string> = { 'saint peter': 'Saint Peter', dijon: 'Dijon', cajun: 'Cajun', 'blue calm': 'Blue Calm', 'monterrey jack': 'Monterrey Jack', alfredo: 'Alfredo', pomarola: 'Pomarola', 'peg pig': 'Peg Pig', 'br spices': 'BR Spices', isopure: 'Isopure', infusions: 'Infusions', puravida: 'Puravida', fanta: 'Fanta', diet: 'Diet', truvia: 'Truvia' };

/** "ralado", "bem picado", "em cubos": só jeito de preparar, sem ingrediente */
export const soDescritivo = (s: string) => new RegExp('^(' + DESCRITIVOS.join('|') + ')$', 'i').test(s.trim());

export type NomeLimpo = { nome: string; obs: string[] };

export function limpaNome(original: string): NomeLimpo {
  let nome = original.replace(/\s+/g, ' ').trim().replace(/,?\s+ou$/i, '').replace(/\s+([,;])/g, '$1').replace(/[,;]$/, '');
  const obs: string[] = [];
  // listas, contas e frases inteiras (preparo que veio no lugar errado) ficam como estão
  if (/[+•￼]|^ou\s/.test(nome) || nome.split(' ').length > 12) return { nome, obs };
  nome = nome.toLowerCase().replace(PROPRIOS, (w) => PROPRIOS_CERTO[w.toLowerCase()] ?? w);
  // alho desidratado é o alho em pó (antes que "desidratado" vire descritivo)
  nome = nome.replace(/^alho (desidratado|granulado)( em pó)?(?=$|[ ,;])/, 'alho em pó');
  const pre = nome.match(PREFIXO);
  if (pre) {
    obs.push(pre[1]);
    nome = pre[2];
  }
  // "raspas de 1/2 limão", "suco de meio limão"
  const rs = nome.match(/^(raspas|suco) de (1\/2|meio|1) (limão|laranja)( .+)?$/i);
  if (rs) {
    nome = rs[1] + ' de ' + rs[3];
    obs.push('de ' + rs[2] + ' ' + rs[3] + (rs[4] ?? ''));
  }
  // "— ajuda na estrutura", ", se preferir", " para pincelar", " pra finalizar"
  const uso = nome.match(/^(.+?)(?:\s*[—–]\s+|,?\s+(?=(?:para|pra|se)\s))(.+)$/i);
  if (uso && !MANTER.test(nome)) {
    nome = uso[1].trim();
    const o = uso[2].trim();
    if (!/^para o marido$/i.test(o)) obs.unshift(o);
  }
  // descritivos do fim pro começo: "cebola grande picada" -> cebola (grande, picada)
  const desc: string[] = [];
  for (let i = 0; i < 6 && !MANTER.test(nome); i++) {
    const m = nome.match(DESC);
    if (!m || /^(de|do|da|em)$/i.test(m[1].trim())) break;
    desc.unshift(m[2].toLowerCase());
    nome = m[1].trim().replace(/(,| e)$/, '');
  }
  for (const [re, novo] of SINONIMOS) {
    if (re.test(nome)) {
      nome = nome.replace(re, novo);
      break;
    }
  }
  // depois do sinônimo pode sobrar descritivo ("cenouras médias" -> "cenoura médias")
  for (let i = 0; i < 3 && !MANTER.test(nome); i++) {
    const m = nome.match(DESC);
    if (!m) break;
    desc.unshift(m[2].toLowerCase());
    nome = m[1].trim().replace(/(,| e)$/, '');
  }
  const d = desc.filter((x) => !/^in natura$/i.test(x)).join(', ');
  return { nome, obs: [d, ...obs].filter(Boolean) };
}

/** "1 ovo", "3 ovos"; "2 claras"; "2 filés de Saint Peter". Só a primeira palavra, e só quando o nome é "X" ou "X de …". */
export function pluralIng(nome: string, q: number | null): string {
  if (q == null || q <= 1) return nome;
  const m = nome.match(/^(\S+)((?:\s+(?:de|do|da|dos|das)\s.*)?)$/);
  if (!m) return nome;
  const w = m[1];
  if (/[sxz]$/i.test(w) || /[^\p{L}]/u.test(w)) return nome;
  let p = w;
  if (/ão$/i.test(w)) p = w.replace(/ão$/i, 'ões');
  else if (/[aeiouáéíóúâêô]$/i.test(w)) p = w + 's';
  else if (/m$/i.test(w)) p = w.replace(/m$/i, 'ns');
  else if (/r$/i.test(w)) p = w + 'es';
  else if (/l$/i.test(w)) p = w.replace(/l$/i, 'is');
  else return nome;
  return p + m[2];
}

// Temperos que costumam vir juntos numa linha só: "sal, pimenta-do-reino e páprica a gosto"
const TEMPEROS = /^(sal|pimenta|pimenta-do-reino|alho em pó|cebola em pó|páprica|páprica doce|páprica defumada|noz-moscada|orégano|ervas|ervas finas|temperos|cominho|tomilho|alecrim|salsinha|cebolinha|cúrcuma|curry em pó|gengibre em pó|canela)$/i;

/** "cebola e alho em pó, sal, pimenta-do-reino" -> ["cebola em pó", "alho em pó", "sal", "pimenta-do-reino"]; null se não for uma lista de temperos. */
export function separaTemperos(nome: string): string[] | null {
  const partes = nome.trim().split(/\s*,\s*|\s+e\s+/).map((x) => x.trim()).filter(Boolean);
  if (partes.length < 2) return null;
  // "cebola e alho em pó": o "em pó" vale para os dois
  for (let i = partes.length - 2; i >= 0; i--) {
    const suf = partes[i + 1].match(/\s(em pó)$/);
    if (suf && !/\s/.test(partes[i]) && !TEMPEROS.test(partes[i])) partes[i] += ' ' + suf[1];
    else if (suf && /^(cebola|alho|gengibre)$/i.test(partes[i])) partes[i] += ' ' + suf[1];
  }
  const nomes = partes.map((x) => (/^pimenta$/i.test(x) ? 'pimenta-do-reino' : x.toLowerCase()));
  return nomes.every((x) => TEMPEROS.test(x)) ? nomes : null;
}
