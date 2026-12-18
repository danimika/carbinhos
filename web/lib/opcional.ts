/**
 * "Opcional" escrito na observação do ingrediente vira a marcação própria (Item.opcional):
 * tira a palavra e o separador dela e deixa o resto da observação.
 *   "opcional, só pra cor" -> "só pra cor";  "ralada; opcional" -> "ralada";  "opcional" -> ""
 * Não mexe quando "opcional" está no meio de uma frase ("não é opcional", "fica opcional se…").
 */
export function separarOpcional(obs: string): { obs: string; opcional: boolean } {
  const t = obs.trim();
  // "opcional" como item da observação: no começo, ou logo depois de , ; ( ou travessão
  const re = /(^|[,;(]\s*|\s[–-]\s*)opcional\b\s*([,;:)–-]\s*)?/i;
  if (!re.test(t) || /n[ãa]o\s+(é\s+)?opcional/i.test(t)) return { obs: t, opcional: false };
  const resto = t
    .replace(re, (_m, antes: string, depois?: string) => (antes && depois ? antes : ''))
    .replace(/\(\s*\)/g, '')
    .replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '')
    .replace(/\s*([,;])\s*[,;]\s*/g, '$1 ')
    .replace(/^mas\s+/i, '') // "opcional, mas combina muito" -> "combina muito"
    .trim();
  return { obs: resto, opcional: true };
}

/** Nome de grupo que só diz "opcionais" (os itens voltam para o grupo de cima, marcados). */
export const grupoSoOpcional = (nome: string) => /^\s*opciona(l|is)\s*:?\s*$/i.test(nome);
