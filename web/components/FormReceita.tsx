'use client';
/*
 * Criar/editar receita numa janela com rodapé fixo (Excluir · Cancelar · Salvar).
 * "Colar receita em texto" preenche tudo a partir do texto do Instagram/WhatsApp.
 * Ingredientes e passos: arraste pela alça ⠿ para mudar a ordem ou levar para outro grupo.
 * Cada ingrediente pode ter alternativas ("ou"), com a mesma quantidade ou outra.
 */
import { Icone } from './Icone';
import { useRef, useState } from 'react';
import Janela from './Janela';
import Confirmar from './Confirmar';
import Combo, { opcoesDe, type Opcao } from './Combo';
import GruposArrastaveis, { type G } from './Arrastavel';
import { useApp } from './Provedor';
import { apagarReceita, carregarDados, enviarFoto, salvarReceita } from '@/lib/dados';
import { fotoUrl } from './Foto';
import { opcoesOu, qtdTexto } from '@/lib/medidas';
import { ligarReceitas, parseReceita, separarReceitas, tiraEmoji, type ReceitaLida } from '@/lib/parser';
import { slug } from '@/lib/texto';
import type { Dados, Item, Nutricao, Receita } from '@/lib/tipos';
import { CAMPOS_NUTRI, temNutricao } from '@/lib/nutricao';

type Alt = { k: number; qtd: string; unidade: string; ingrediente: string; obs: string; link: string; verLoja: boolean; junto?: boolean }; // junto: usa com a anterior (ou saquê seco + adoçante)
type LinhaIng = Alt & { aGosto: boolean; opcional: boolean; alts: Alt[]; receita: string; verLink: boolean };
type LinhaPasso = { k: number; passo: string };

let seq = 0;
const nova = () => ++seq;
const ingVazio = (): LinhaIng => ({ k: nova(), qtd: '', unidade: '', ingrediente: '', obs: '', link: '', verLoja: false, aGosto: false, opcional: false, alts: [], receita: '', verLink: false });
const passoVazio = (): LinhaPasso => ({ k: nova(), passo: '' });
const deAlt = (it: Item): Alt => ({ k: nova(), qtd: qtdTexto(it.qtd), unidade: it.unidade, ingrediente: it.ingrediente, obs: it.obs, link: it.link ?? '', verLoja: false, junto: !!it.junto });
/** Para gravar: sem linhas em branco, e o primeiro de cada "ou" nunca é um "e". */
const paraGravar = (alts: Alt[]) => opcoesOu(alts).flatMap((xs) => xs.map((a, n) => ({ qtd: a.qtd, unidade: a.unidade, ingrediente: a.ingrediente, obs: a.obs, link: a.link.trim(), junto: n > 0 })));
const deItem = (it: Item): LinhaIng => ({
  k: nova(), qtd: qtdTexto(it.qtd), unidade: it.unidade === 'a_gosto' ? '' : it.unidade,
  ingrediente: it.ingrediente, obs: it.obs, aGosto: it.aGosto || it.unidade === 'a_gosto', opcional: !!it.opcional, link: it.link ?? '', verLoja: false,
  alts: (it.alternativas ?? []).map(deAlt),
  receita: it.receita ?? '', verLink: false,
});
function gruposIng(gs: { nome: string; itens: Item[] }[]): G<LinhaIng>[] {
  return gs.length
    ? gs.map((g) => ({ k: nova(), nome: g.nome, itens: g.itens.length ? g.itens.map(deItem) : [ingVazio()] }))
    : [{ k: nova(), nome: '', itens: [ingVazio(), ingVazio(), ingVazio()] }];
}
function gruposPasso(gs: { nome: string; itens: { passo: string }[] }[]): G<LinhaPasso>[] {
  return gs.length
    ? gs.map((g) => ({ k: nova(), nome: g.nome, itens: g.itens.map((p) => ({ k: nova(), passo: p.passo })) }))
    : [{ k: nova(), nome: '', itens: [passoVazio()] }];
}

/** Nutrição <-> campos de texto do formulário (vírgula decimal). */
function paraTexto(n: Nutricao | null): Record<string, string> {
  const o: Record<string, string> = { porcao: n?.porcao ?? '' };
  for (const c of CAMPOS_NUTRI) o[c.k] = n?.[c.k] != null ? String(n[c.k]).replace('.', ',') : '';
  return o;
}
function deTexto(t: Record<string, string>): Nutricao | null {
  const n: Nutricao = {};
  for (const c of CAMPOS_NUTRI) {
    const v = parseFloat((t[c.k] ?? '').replace(',', '.').replace(/[^\d.]/g, ''));
    if (!isNaN(v)) n[c.k] = v;
  }
  if (!temNutricao(n)) return null;
  n.porcao = t.porcao?.trim() || 'por porção';
  return n;
}

type Props = { receita: Receita | null; onFechar: () => void; onSalvou: (d: Dados, id: string | null) => void };

export default function FormReceita({ receita: r, onFechar, onSalvou }: Props) {
  const { dados, recarregar } = useApp();
  const [nome, setNome] = useState(r?.nome ?? '');
  const [id, setId] = useState(r?.id ?? '');
  const [idManual, setIdManual] = useState(!!r);
  const [rendimento, setRendimento] = useState(r?.rendimento ?? '');
  const [tempo, setTempo] = useState(r?.tempo ?? '');
  const [insta, setInsta] = useState(r?.insta ?? '');
  const [foto, setFoto] = useState(r?.foto ?? '');
  const [obs, setObs] = useState(r?.obs ?? '');
  const [nutri, setNutri] = useState<Record<string, string>>(() => paraTexto(r?.nutricao ?? null));
  const [rascunho, setRascunho] = useState(r?.rascunho ?? false);
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const [tags, setTags] = useState<string[]>(r?.tags ?? []);
  const [categoria, setCategoria] = useState(r?.categoria ?? '');
  const [grupos, setGrupos] = useState(() => gruposIng(r?.grupos ?? []));
  const [passos, setPassos] = useState(() => gruposPasso(r?.passos ?? []));
  const [texto, setTexto] = useState('');
  const [importAberto, setImportAberto] = useState(!r);
  const [msgImport, setMsgImport] = useState('');
  const [outras, setOutras] = useState<ReceitaLida[]>([]); // receitas a mais no texto colado
  const [salvandoOutras, setSalvandoOutras] = useState(false);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState<'' | 'salvando' | 'excluindo'>('');
  const [confirmaExcluir, setConfirmaExcluir] = useState(false);
  const ultimoPasso = useRef<{ pk: number; el: HTMLTextAreaElement } | null>(null);
  const [focoPasso, setFocoPasso] = useState<number | null>(null); // passo em edição: os {ingredientes} aparecem logo acima dele

  if (!dados) return null;
  const opsUnidade: Opcao[] = dados.unidades.filter((u) => u.codigo !== 'a_gosto').map((u) => ({ v: u.codigo, t: u.nome }));
  const opsIng = opcoesDe(dados.ingredientes);
  const opsTags = opcoesDe(dados.tags.map((t) => t.tag));
  const opsCats = opcoesDe(dados.categorias.map((c) => c.nome));
  const opsReceitas: Opcao[] = dados.receitas
    .filter((x) => x.id !== r?.id)
    .map((x) => ({ v: x.id, t: x.nome || x.id }))
    .sort((a, b) => a.t.localeCompare(b.t, 'pt-BR'));
  const nomesIng = [
    ...new Set(grupos.flatMap((g) => g.itens.flatMap((i) => [i.ingrediente, ...i.alts.map((a) => a.ingrediente)]).map((n) => n.trim()).filter(Boolean))),
  ];

  function mudarNome(v: string) {
    setNome(v);
    if (!idManual) setId(slug(v));
  }

  // ---- ingredientes ----
  const mudarGrupo = (gk: number, f: (g: G<LinhaIng>) => G<LinhaIng>) => setGrupos((gs) => gs.map((g) => (g.k === gk ? f(g) : g)));
  // a linha é achada pela chave, em qualquer grupo (pode ter sido arrastada)
  const mudarIng = (ik: number, f: (i: LinhaIng) => LinhaIng) =>
    setGrupos((gs) => gs.map((g) => ({ ...g, itens: g.itens.map((i) => (i.k === ik ? f(i) : i)) })));
  const mudarAlt = (ik: number, ak: number, campo: Partial<Alt>) =>
    mudarIng(ik, (i) => ({ ...i, alts: i.alts.map((a) => (a.k === ak ? { ...a, ...campo } : a)) }));
  // "+ e": outro ingrediente logo depois deste, para usar os dois juntos
  const juntarAlt = (ik: number, ak: number) =>
    mudarIng(ik, (i) => ({ ...i, alts: i.alts.flatMap((a) => (a.k === ak ? [a, { ...deAlt({ qtd: '', unidade: '', ingrediente: '', obs: '', aGosto: false }), junto: true }] : [a])) }));
  // tirou o primeiro da combinação: o seguinte passa a ser o "ou"
  const tirarAlt = (ik: number, ak: number) =>
    mudarIng(ik, (i) => {
      const n = i.alts.findIndex((a) => a.k === ak);
      return { ...i, alts: i.alts.map((a, x) => (x === n + 1 && !i.alts[n].junto ? { ...a, junto: false } : a)).filter((a) => a.k !== ak) };
    });
  const tirarIng = (ik: number) => setGrupos((gs) => gs.map((g) => ({ ...g, itens: g.itens.filter((i) => i.k !== ik) })));

  // ---- passos ----
  const mudarGP = (gk: number, f: (g: G<LinhaPasso>) => G<LinhaPasso>) => setPassos((gs) => gs.map((g) => (g.k === gk ? f(g) : g)));
  const mudarPasso = (pk: number, passo: string) =>
    setPassos((gs) => gs.map((g) => ({ ...g, itens: g.itens.map((p) => (p.k === pk ? { ...p, passo } : p)) })));
  const tirarPasso = (pk: number) => setPassos((gs) => gs.map((g) => ({ ...g, itens: g.itens.filter((p) => p.k !== pk) })));

  function inserirNoPasso(nomeIng: string) {
    const u = ultimoPasso.current;
    if (!u || !document.body.contains(u.el)) return;
    const el = u.el;
    const i = el.selectionStart;
    const f = el.selectionEnd;
    const antes = el.value.slice(0, i);
    const ins = (antes && !/\s$/.test(antes) ? ' ' : '') + '{' + nomeIng + '}';
    mudarPasso(u.pk, antes + ins + el.value.slice(f));
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = i + ins.length;
    });
  }

  function importar() {
    if (!texto.trim()) {
      setMsgImport('Cole o texto da receita primeiro.');
      return;
    }
    const partes = separarReceitas(texto);
    const lidas = partes.map((t) => parseReceita(t, dados!.unidades));
    // mesmo nome (ex.: "Camarão (com alho em pó)" e "Camarão (versão leve)"): o nome fica com o que está entre parênteses
    const repetidos = lidas.filter((x) => lidas.filter((y) => y.nome === x.nome).length > 1);
    lidas.forEach((x, i) => {
      if (!repetidos.includes(x)) return;
      const titulo = tiraEmoji(partes[i].split('\n')[0].trim());
      const extra = titulo.slice(x.nome.length).trim().replace(/^\(|\)$/g, '');
      x.nome = titulo;
      x.obs = x.obs.split('\n').filter((l, k) => !(k === 0 && l === extra)).join('\n');
    });
    const [p, ...resto] = lidas;
    const ligadas = ligarReceitas(p, dados!.receitas.filter((x) => x.id !== r?.id));
    if (p.nome) {
      setNome(p.nome);
      if (!idManual) setId(slug(p.nome));
    }
    if (p.rendimento) setRendimento(p.rendimento);
    if (p.tempo) setTempo(p.tempo);
    if (p.nutricao) setNutri(paraTexto(p.nutricao));
    if (p.obs) setObs(p.obs);
    if (p.grupos.length) setGrupos(gruposIng(p.grupos));
    if (p.passos.length) setPassos(gruposPasso(p.passos));
    const n = p.grupos.reduce((s, g) => s + g.itens.length, 0);
    const np = p.passos.reduce((s, g) => s + g.itens.length, 0);
    const lig = ligadas.length ? ` Ligada a ${ligadas.map((x) => '“' + x + '”').join(', ')} (com o ícone de corrente), que já está no caderno: tirei os ingredientes e o preparo dela daqui.` : '';
    const mais = resto.length ? ` O texto tinha mais ${resto.length === 1 ? 'uma receita' : resto.length + ' receitas'}: aqui ficou só a primeira.` : '';
    setOutras(resto);
    setMsgImport(`Pronto: ${n} ingredientes e ${np} passos.${lig}${mais} Confira antes de salvar.`);
    setImportAberto(false);
  }

  /** Nome repetido pode (dois "Bolo de cenoura" diferentes): o identificador ganha -2, -3… */
  function idLivre(base: string, usados: string[] = []): string {
    const tem = (x: string) => usados.includes(x) || dados!.receitas.some((o) => o.id === x && o.id !== r?.id);
    let n = 1;
    let v = base;
    while (tem(v)) v = base + '-' + ++n;
    return v;
  }

  /** As receitas a mais do texto colado vão direto para os rascunhos, na mesma categoria. */
  async function salvarOutras() {
    setSalvandoOutras(true);
    setErro('');
    const feitas: string[] = [];
    const feitasIds: string[] = [];
    try {
      for (const o of outras) {
        ligarReceitas(o, dados!.receitas);
        const oid = idLivre(slug(o.nome), feitasIds);
        feitasIds.push(oid);
        await salvarReceita({
          id: oid, id_original: '', nome: o.nome, rendimento: o.rendimento, tempo: o.tempo, insta: '', foto: '', obs: o.obs, nutricao: o.nutricao,
          tags: [], categoria, rascunho: true,
          grupos: o.grupos.map((g) => ({
            nome: g.nome,
            itens: g.itens.map((i) => {
              const l = deItem(i);
              return { qtd: l.qtd, unidade: l.unidade, ingrediente: l.ingrediente, obs: l.obs, aGosto: l.aGosto, opcional: l.opcional, receita: l.receita, alternativas: paraGravar(l.alts) };
            }),
          })),
          passos: o.passos,
        });
        feitas.push(o.nome);
      }
      setOutras([]);
      setMsgImport(`Salvei nos rascunhos: ${feitas.map((x) => '“' + x + '”').join(', ')}.`);
      recarregar();
    } catch (e) {
      setOutras(outras.filter((o) => !feitas.includes(o.nome)));
      setErro('Não consegui salvar “' + outras[feitas.length]?.nome + '”: ' + (e as Error).message);
    } finally {
      setSalvandoOutras(false);
    }
  }

  async function salvar() {
    if (!nome.trim()) {
      setErro('Dê um nome para a receita.');
      return;
    }
    setOcupado('salvando');
    setErro('');
    try {
      const novoId = await salvarReceita({
        // identificador digitado à mão fica como está (e avisa se já existir); o automático desvia de repetidos
        id: idManual ? slug(id || nome) : idLivre(slug(id || nome)), id_original: r?.id ?? '', nome, rendimento, tempo, insta, foto, obs, tags, categoria, rascunho, nutricao: deTexto(nutri),
        grupos: grupos.map((g) => ({
          nome: g.nome.trim(),
          itens: g.itens.map((i) => ({
            qtd: i.qtd, unidade: i.unidade, ingrediente: i.ingrediente, obs: i.obs, aGosto: i.aGosto, opcional: i.opcional, link: i.link.trim(), receita: i.receita,
            alternativas: paraGravar(i.alts),
          })),
        })),
        passos: passos.map((g) => ({ nome: g.nome.trim(), itens: g.itens.map((p) => ({ passo: p.passo })) })),
      });
      onSalvou(await carregarDados(), novoId);
    } catch (e) {
      setErro((e as Error).message);
      setOcupado('');
    }
  }

  async function escolheuFoto(f: File | undefined) {
    if (!f) return;
    setEnviando(true);
    setErro('');
    try {
      setFoto(await enviarFoto(f, slug(id || nome)));
    } catch (e) {
      setErro('A foto não foi: ' + (e as Error).message);
    } finally {
      setEnviando(false);
      if (arquivo.current) arquivo.current.value = '';
    }
  }

  async function excluir() {
    if (!r) return;
    setConfirmaExcluir(false);
    setOcupado('excluindo');
    setErro('');
    try {
      await apagarReceita(r.id);
      onSalvou(await carregarDados(), null);
    } catch (e) {
      setErro((e as Error).message);
      setOcupado('');
    }
  }

  // topo de um grupo (ingredientes ou passos): nome, subir/descer, novo grupo logo abaixo e remover
  function topoGrupo<T>(dica: string, g: G<T>, set: (f: (gs: G<T>[]) => G<T>[]) => void, i: number, total: number) {
    const mover = (d: number) =>
      set((gs) => {
        const a = gs.findIndex((x) => x.k === g.k);
        const b = a + d;
        if (a < 0 || b < 0 || b >= gs.length) return gs;
        const n = [...gs];
        [n[a], n[b]] = [n[b], n[a]];
        return n;
      });
    return (
      <div className="fgrupo-top">
        <input className="gnome" placeholder={dica} value={g.nome} onChange={(e) => set((gs) => gs.map((x) => (x.k === g.k ? { ...x, nome: e.target.value } : x)))} />
        <button type="button" className="gbtn" title="Subir o grupo" aria-label="Subir o grupo" disabled={i === 0} onClick={() => mover(-1)}>
          <Icone nome="subir" tam={16} />
        </button>
        <button type="button" className="gbtn" title="Descer o grupo" aria-label="Descer o grupo" disabled={i === total - 1} onClick={() => mover(1)}>
          <Icone nome="descer" tam={16} />
        </button>
        <button
          type="button"
          className="gbtn"
          title="Novo grupo logo abaixo deste"
          aria-label="Novo grupo logo abaixo deste"
          onClick={() =>
            set((gs) => {
              const a = gs.findIndex((x) => x.k === g.k);
              return [...gs.slice(0, a + 1), { k: nova(), nome: '', itens: [] }, ...gs.slice(a + 1)];
            })
          }
        >
          <Icone nome="mais" tam={16} />
        </button>
        <button type="button" className="mini" title="Remover grupo" onClick={() => set((gs) => gs.filter((x) => x.k !== g.k))}>×</button>
      </div>
    );
  }

  return (
    <Janela onFechar={onFechar} bloquearEsc larga>
      <div className="sheet-head">
        <div>
          <p className="eyebrow">{r ? r.nome : 'Caderninho'}</p>
          <h2>{r ? 'Editar receita' : 'Nova receita'}</h2>
        </div>
        <button type="button" className="icon-x" onClick={onFechar} aria-label="Fechar">×</button>
      </div>

      <div className="sheet-body">
        <details className="importar" open={importAberto} onToggle={(e) => setImportAberto((e.target as HTMLDetailsElement).open)}>
          <summary>Colar receita em texto</summary>
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Cole aqui a receita inteira (título, ingredientes e modo de preparo)"
            autoFocus={!r}
          />
          <div className="linha">
            <button type="button" className="btn ghost tiny" onClick={importar}>Preencher o formulário</button>
          </div>
        </details>
        {msgImport && <p className="hint">{msgImport}</p>}
        {outras.length > 0 && (
          <div className="faixa-rascunho">
            <span>
              {outras.length === 1 ? 'Outra receita no texto: ' : 'Outras receitas no texto: '}
              {outras.map((o) => '“' + o.nome + '”').join(', ')}
            </span>
            <button type="button" className="btn tiny" disabled={salvandoOutras} onClick={salvarOutras}>
              {salvandoOutras ? 'Salvando…' : outras.length === 1 ? 'Salvar como rascunho' : 'Salvar como rascunhos'}
            </button>
          </div>
        )}

        <label className="field nome">
          Nome
          <input value={nome} onChange={(e) => mudarNome(e.target.value)} />
        </label>
        <div className="foto-campo">
          {fotoUrl(foto) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fotoUrl(foto)} alt="Foto da receita" />
          ) : (
            <div className="foto-vazia" aria-hidden="true"><Icone nome="prato" tam={30} /></div>
          )}
          <div className="foto-botoes">
            <input ref={arquivo} type="file" accept="image/*" hidden onChange={(e) => escolheuFoto(e.target.files?.[0])} />
            <button type="button" className="btn ghost tiny" onClick={() => arquivo.current?.click()} disabled={enviando}>
              {enviando ? 'Enviando…' : foto ? 'Trocar foto' : 'Pôr foto'}
            </button>
            {foto && (
              <button type="button" className="btn ghost tiny" onClick={() => setFoto('')} disabled={enviando}>Tirar foto</button>
            )}
            <span className="hint">{foto ? '' : insta ? 'Sem foto, aparece o post do Instagram.' : 'Do celular ou do computador.'}</span>
          </div>
        </div>
        <label className="check-rascunho">
          <input type="checkbox" checked={rascunho} onChange={(e) => setRascunho(e.target.checked)} />
          <span>Rascunho: só eu vejo (desmarque para publicar)</span>
        </label>

        <div className="duas">
          <label className="field">
            Rendimento
            <input value={rendimento} onChange={(e) => setRendimento(e.target.value)} />
          </label>
          <label className="field">
            Tempo (min)
            <input value={tempo} inputMode="numeric" onChange={(e) => setTempo(e.target.value)} />
          </label>
        </div>
        <div className="duas cat-tags">
          <div className="field">
            Categoria
            <Combo opcoes={opsCats} valor={categoria} onChange={setCategoria} criar dica="ex.: Peixes, Doces" />
          </div>
          <div className="field">
            Tags
            <Combo opcoes={opsTags} valor={tags} onChange={setTags} multi criar dica="Escolha ou digite" />
          </div>
        </div>

        <p className="sub">Ingredientes</p>
        <p className="hint">Arraste pela alça ⠿ para mudar a ordem ou passar para outro grupo. “+ ou” adiciona uma alternativa; nela, “+ e” junta outro ingrediente (ou saquê + adoçante).</p>
        <div>
          <GruposArrastaveis
            grupos={grupos}
            onMudar={setGrupos}
            grupo={(g, lista) => (
              <div className="fgrupo" key={g.k}>
                {topoGrupo('Nome do grupo, ex.: Secos (opcional)', g, setGrupos, grupos.indexOf(g), grupos.length)}
                {lista}
                <button type="button" className="addlink" onClick={() => mudarGrupo(g.k, (x) => ({ ...x, itens: [...x.itens, ingVazio()] }))}>
                  + Ingrediente
                </button>
              </div>
            )}
            item={(it, _g, alca) => (
              <>
                <div className="com-alca">
                  {alca}
                  <div className={'fing' + (it.aGosto ? ' agosto' : '')}>
                    <input
                      className="fq"
                      inputMode="decimal"
                      placeholder={it.aGosto ? 'sugestão' : 'qtd'}
                      title={it.aGosto ? 'Quantidade sugerida (opcional)' : ''}
                      value={it.qtd}
                      onChange={(e) => mudarIng(it.k, (i) => ({ ...i, qtd: e.target.value }))}
                    />
                    <Combo className="fu" opcoes={opsUnidade} valor={it.unidade} onChange={(v) => mudarIng(it.k, (i) => ({ ...i, unidade: v }))} criar dica="unidade" />
                    <Combo className="fi" opcoes={opsIng} valor={it.ingrediente} onChange={(v) => mudarIng(it.k, (i) => ({ ...i, ingrediente: v }))} criar dica="ingrediente" />
                    <input className="fo" placeholder="obs" value={it.obs} onChange={(e) => mudarIng(it.k, (i) => ({ ...i, obs: e.target.value }))} />
                    <span className="fchks">
                      <label className="fg-l" title="Marque se for a gosto. A quantidade vira só uma sugestão.">
                        <input type="checkbox" checked={it.aGosto} onChange={(e) => mudarIng(it.k, (i) => ({ ...i, aGosto: e.target.checked }))} /> a gosto
                      </label>
                      <label className="fg-l" title="Marque se der para fazer a receita sem este ingrediente.">
                        <input type="checkbox" checked={it.opcional} onChange={(e) => mudarIng(it.k, (i) => ({ ...i, opcional: e.target.checked }))} /> opcional
                      </label>
                    </span>
                    <span className="fbts">
                      <button
                        type="button"
                        className="mais-ou"
                        title="Adicionar alternativa (ou…)"
                        onClick={() => mudarIng(it.k, (i) => ({ ...i, alts: [...i.alts, { k: nova(), qtd: i.qtd, unidade: i.unidade, ingrediente: '', obs: '', link: '', verLoja: false }] }))}
                      >
                        + ou
                      </button>
                      <button
                        type="button"
                        className={'mais-ou link' + (it.receita ? ' on' : '')}
                        title="Ligar a uma receita que ensina a fazer este ingrediente"
                        onClick={() => mudarIng(it.k, (i) => ({ ...i, verLink: true }))}
                      >
                        <Icone nome="ligar" tam={15} />
                      </button>
                      <button
                        type="button"
                        className={'mais-ou link' + (it.link ? ' on' : '')}
                        title="Link do produto (onde comprar)"
                        onClick={() => mudarIng(it.k, (i) => ({ ...i, verLoja: true }))}
                      >
                        <Icone nome="loja" tam={15} />
                      </button>
                    </span>
                    <button type="button" className="mini" title="Remover" onClick={() => tirarIng(it.k)}>×</button>
                  </div>
                </div>
                {(it.verLink || it.receita) && (
                  <div className="falt flink">
                    <span className="ou"><Icone nome="ligar" tam={15} /></span>
                    <Combo
                      className="fr"
                      opcoes={opsReceitas}
                      valor={it.receita}
                      onChange={(v) => mudarIng(it.k, (i) => ({ ...i, receita: v }))}
                      dica="receita que ensina a fazer (ex.: arroz de couve-flor)"
                    />
                    <button type="button" className="mini" title="Desligar da receita" onClick={() => mudarIng(it.k, (i) => ({ ...i, receita: '', verLink: false }))}>
                      ×
                    </button>
                  </div>
                )}
                {(it.verLoja || it.link) && (
                  <div className="falt flink">
                    <span className="ou" title="Link do produto"><Icone nome="loja" tam={15} /></span>
                    <input className="fr" type="url" inputMode="url" placeholder="link do produto (https://…)" value={it.link} onChange={(e) => mudarIng(it.k, (i) => ({ ...i, link: e.target.value }))} />
                    <button type="button" className="mini" title="Tirar o link" onClick={() => mudarIng(it.k, (i) => ({ ...i, link: '', verLoja: false }))}>
                      ×
                    </button>
                  </div>
                )}
                {it.alts.map((a, n) => (
                  <div key={a.k}>
                  <div className="falt">
                    <span className="ou">{a.junto ? 'e' : 'ou'}</span>
                    <input className="fq" inputMode="decimal" placeholder="qtd" value={a.qtd} onChange={(e) => mudarAlt(it.k, a.k, { qtd: e.target.value })} />
                    <Combo className="fu" opcoes={opsUnidade} valor={a.unidade} onChange={(v) => mudarAlt(it.k, a.k, { unidade: v })} criar dica="unidade" />
                    <Combo className="fi" opcoes={opsIng} valor={a.ingrediente} onChange={(v) => mudarAlt(it.k, a.k, { ingrediente: v })} criar dica={a.junto ? 'ingrediente que vai junto' : 'ingrediente alternativo'} />
                    <input className="fo" placeholder="obs" value={a.obs} onChange={(e) => mudarAlt(it.k, a.k, { obs: e.target.value })} />
                    <span className="fbts-alt">
                      {/* só no último da combinação; nos outros guarda o lugar, para as linhas ficarem alinhadas */}
                      <button type="button" className="mais-ou" style={it.alts[n + 1]?.junto ? { visibility: 'hidden' } : undefined} title="Usar mais um ingrediente junto com este" onClick={() => juntarAlt(it.k, a.k)}>+ e</button>
                      <button type="button" className={'mais-ou link' + (a.link ? ' on' : '')} title="Link do produto (onde comprar)" onClick={() => mudarAlt(it.k, a.k, { verLoja: true })}>
                        <Icone nome="loja" tam={15} />
                      </button>
                      <button
                        type="button"
                        className="mini"
                        title="Remover alternativa"
                        onClick={() => tirarAlt(it.k, a.k)}
                      >
                        ×
                      </button>
                    </span>
                  </div>
                  {(a.verLoja || a.link) && (
                    <div className="falt flink flink-alt">
                      <span className="ou" title="Link do produto"><Icone nome="loja" tam={15} /></span>
                      <input className="fr" type="url" inputMode="url" placeholder={'link do produto: ' + (a.ingrediente || 'alternativa')} value={a.link} onChange={(e) => mudarAlt(it.k, a.k, { link: e.target.value })} />
                      <button type="button" className="mini" title="Tirar o link" onClick={() => mudarAlt(it.k, a.k, { link: '', verLoja: false })}>
                        ×
                      </button>
                    </div>
                  )}
                  </div>
                ))}
              </>
            )}
          />
        </div>
        <button type="button" className="addlink" onClick={() => setGrupos((gs) => [...gs, { k: nova(), nome: '', itens: [] }])}>
          + Grupo de ingredientes
        </button>

        <p className="sub">Modo de preparo</p>
        <p className="hint">
          Para mostrar a quantidade de um ingrediente no passo, escreva o nome dele entre chaves, ex.: {'{sal}'} → (s. ½ cc).
          Clicando num passo, os ingredientes aparecem logo acima dele para inserir.
        </p>
        <div>
          <GruposArrastaveis
            grupos={passos}
            onMudar={setPassos}
            grupo={(g, lista) => (
              <div className="fgrupo" key={g.k}>
                {topoGrupo('Nome do grupo, ex.: Massa (opcional)', g, setPassos, passos.indexOf(g), passos.length)}
                {lista}
                <button type="button" className="addlink" onClick={() => mudarGP(g.k, (x) => ({ ...x, itens: [...x.itens, passoVazio()] }))}>
                  + Passo
                </button>
              </div>
            )}
            item={(p, _g, alca) => (
              <div className="com-alca fpasso">
                {focoPasso === p.k && nomesIng.length > 0 && (
                  <div className="sugs sugs-passo">
                    {nomesIng.map((n) => (
                      <button key={n} type="button" className="chip" onMouseDown={(e) => e.preventDefault()} onClick={() => inserirNoPasso(n)}>
                        {'{' + n + '}'}
                      </button>
                    ))}
                  </div>
                )}
                {alca}
                <textarea
                  placeholder="Descreva o passo"
                  value={p.passo}
                  onFocus={(e) => {
                    ultimoPasso.current = { pk: p.k, el: e.target };
                    setFocoPasso(p.k);
                  }}
                  onChange={(e) => mudarPasso(p.k, e.target.value)}
                />
                <button type="button" className="mini" title="Remover" onClick={() => tirarPasso(p.k)}>×</button>
              </div>
            )}
          />
        </div>
        <button type="button" className="addlink" onClick={() => setPassos((gs) => [...gs, { k: nova(), nome: '', itens: [] }])}>
          + Grupo de passos
        </button>

        <p className="sub">Mais</p>
        <div className="duas">
          <label className="field">
            Link do Instagram
            <input value={insta} onChange={(e) => setInsta(e.target.value)} />
          </label>
          <label className="field">
            Link da foto (ou use “Pôr foto” lá em cima)
            <input value={foto} onChange={(e) => setFoto(e.target.value)} />
          </label>
        </div>
        <label className="field">
          Observações
          <textarea value={obs} onChange={(e) => setObs(e.target.value)} />
        </label>
        <p className="sub">Informação nutricional</p>
        <p className="hint">Opcional. Na receita aparece com o aviso de que os valores são estimativas feitas por IA.</p>
        <div className="nutri-campos">
          <label className="field base">
            Base
            <input value={nutri.porcao ?? ''} placeholder="por porção, por muffin…" onChange={(e) => setNutri({ ...nutri, porcao: e.target.value })} />
          </label>
          {CAMPOS_NUTRI.map((c) => (
            <label className="field" key={c.k}>
              {c.nome} ({c.un})
              <input value={nutri[c.k] ?? ''} inputMode="decimal" onChange={(e) => setNutri({ ...nutri, [c.k]: e.target.value })} />
            </label>
          ))}
        </div>
        <label className="field">
          Identificador (vai no link; sai do nome)
          <input
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              setIdManual(true);
            }}
          />
        </label>
      </div>

      {confirmaExcluir && r && (
        <Confirmar
          titulo={`Excluir “${r.nome || r.id}”?`}
          mensagem="A receita é apagada de vez, com ingredientes e modo de preparo."
          botao="Excluir"
          onSim={excluir}
          onNao={() => setConfirmaExcluir(false)}
        />
      )}
      <div className="sheet-foot">
        {r && (
          <button type="button" className="btn danger" onClick={() => setConfirmaExcluir(true)} disabled={!!ocupado}>
            {ocupado === 'excluindo' ? 'Excluindo…' : 'Excluir'}
          </button>
        )}
        <div className="dir">
          {erro && <span className="erro">{erro}</span>}
          <button type="button" className="btn ghost" onClick={onFechar} disabled={!!ocupado}>Cancelar</button>
          <button type="button" className="btn primary" onClick={salvar} disabled={!!ocupado || enviando}>
            {ocupado === 'salvando' ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>
    </Janela>
  );
}
