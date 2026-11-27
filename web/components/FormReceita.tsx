'use client';
/*
 * Criar/editar receita numa janela com rodapé fixo (Excluir · Cancelar · Salvar).
 * "Colar receita em texto" preenche tudo a partir do texto do Instagram/WhatsApp.
 */
import { useRef, useState } from 'react';
import Janela from './Janela';
import Combo, { opcoesDe, type Opcao } from './Combo';
import { useApp } from './Provedor';
import { apagarReceita, carregarDados, salvarReceita } from '@/lib/dados';
import { qtdTexto } from '@/lib/medidas';
import { parseReceita } from '@/lib/parser';
import { slug } from '@/lib/texto';
import type { Dados, Item, Receita } from '@/lib/tipos';

type LinhaIng = { k: number; qtd: string; unidade: string; ingrediente: string; obs: string; aGosto: boolean };
type LinhaPasso = { k: number; passo: string };
type G<T> = { k: number; nome: string; itens: T[] };

let seq = 0;
const nova = () => ++seq;
const ingVazio = (): LinhaIng => ({ k: nova(), qtd: '', unidade: '', ingrediente: '', obs: '', aGosto: false });
const passoVazio = (): LinhaPasso => ({ k: nova(), passo: '' });
const deItem = (it: Item): LinhaIng => ({
  k: nova(), qtd: qtdTexto(it.qtd), unidade: it.unidade === 'a_gosto' ? '' : it.unidade,
  ingrediente: it.ingrediente, obs: it.obs, aGosto: it.aGosto || it.unidade === 'a_gosto',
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

type Props = { receita: Receita | null; onFechar: () => void; onSalvou: (d: Dados, id: string | null) => void };

export default function FormReceita({ receita: r, onFechar, onSalvou }: Props) {
  const { dados } = useApp();
  const [nome, setNome] = useState(r?.nome ?? '');
  const [id, setId] = useState(r?.id ?? '');
  const [idManual, setIdManual] = useState(!!r);
  const [categoria, setCategoria] = useState(r?.categoria ?? '');
  const [rendimento, setRendimento] = useState(r?.rendimento ?? '');
  const [tempo, setTempo] = useState(r?.tempo ?? '');
  const [insta, setInsta] = useState(r?.insta ?? '');
  const [foto, setFoto] = useState(r?.foto ?? '');
  const [obs, setObs] = useState(r?.obs ?? '');
  const [tags, setTags] = useState<string[]>(r?.tags ?? []);
  const [grupos, setGrupos] = useState(() => gruposIng(r?.grupos ?? []));
  const [passos, setPassos] = useState(() => gruposPasso(r?.passos ?? []));
  const [texto, setTexto] = useState('');
  const [importAberto, setImportAberto] = useState(!r);
  const [msgImport, setMsgImport] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState<'' | 'salvando' | 'excluindo'>('');
  const [confirmaExcluir, setConfirmaExcluir] = useState(false);
  const ultimoPasso = useRef<{ gk: number; pk: number; el: HTMLTextAreaElement } | null>(null);
  const [focoPasso, setFocoPasso] = useState(false);

  if (!dados) return null;
  const opsUnidade: Opcao[] = dados.unidades.filter((u) => u.codigo !== 'a_gosto').map((u) => ({ v: u.codigo, t: u.nome }));
  const opsIng = opcoesDe(dados.ingredientes);
  const opsCat = opcoesDe([...new Set(dados.receitas.map((x) => x.categoria).filter(Boolean))].sort());
  const opsTags = opcoesDe(dados.tags.map((t) => t.tag));
  const nomesIng = [...new Set(grupos.flatMap((g) => g.itens.map((i) => i.ingrediente.trim()).filter(Boolean)))];

  function mudarNome(v: string) {
    setNome(v);
    if (!idManual) setId(slug(v));
  }

  // ---- ingredientes ----
  const mudarGrupo = (gk: number, f: (g: G<LinhaIng>) => G<LinhaIng>) => setGrupos((gs) => gs.map((g) => (g.k === gk ? f(g) : g)));
  const mudarIng = (gk: number, ik: number, campo: Partial<LinhaIng>) =>
    mudarGrupo(gk, (g) => ({ ...g, itens: g.itens.map((i) => (i.k === ik ? { ...i, ...campo } : i)) }));

  // ---- passos ----
  const mudarGP = (gk: number, f: (g: G<LinhaPasso>) => G<LinhaPasso>) => setPassos((gs) => gs.map((g) => (g.k === gk ? f(g) : g)));

  function inserirNoPasso(nomeIng: string) {
    const u = ultimoPasso.current;
    if (!u || !document.body.contains(u.el)) return;
    const el = u.el;
    const i = el.selectionStart;
    const f = el.selectionEnd;
    const antes = el.value.slice(0, i);
    const ins = (antes && !/\s$/.test(antes) ? ' ' : '') + '{' + nomeIng + '}';
    const novo = antes + ins + el.value.slice(f);
    mudarGP(u.gk, (g) => ({ ...g, itens: g.itens.map((p) => (p.k === u.pk ? { ...p, passo: novo } : p)) }));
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
    const p = parseReceita(texto, dados!.unidades);
    if (p.nome) {
      setNome(p.nome);
      if (!idManual) setId(slug(p.nome));
    }
    if (p.rendimento) setRendimento(p.rendimento);
    if (p.obs) setObs(p.obs);
    if (p.grupos.length) setGrupos(gruposIng(p.grupos));
    if (p.passos.length) setPassos(gruposPasso(p.passos));
    const n = p.grupos.reduce((s, g) => s + g.itens.length, 0);
    const np = p.passos.reduce((s, g) => s + g.itens.length, 0);
    setMsgImport(`Pronto: ${n} ingredientes e ${np} passos. Confira antes de salvar.`);
    setImportAberto(false);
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
        id: slug(id || nome), id_original: r?.id ?? '', nome, categoria, rendimento, tempo, insta, foto, obs, tags,
        grupos: grupos.map((g) => ({ nome: g.nome.trim(), itens: g.itens.map((i) => ({ qtd: i.qtd, unidade: i.unidade, ingrediente: i.ingrediente, obs: i.obs, aGosto: i.aGosto })) })),
        passos: passos.map((g) => ({ nome: g.nome.trim(), itens: g.itens.map((p) => ({ passo: p.passo })) })),
      });
      onSalvou(await carregarDados(), novoId);
    } catch (e) {
      setErro((e as Error).message);
      setOcupado('');
    }
  }

  async function excluir() {
    if (!r) return;
    if (!confirmaExcluir) {
      setConfirmaExcluir(true);
      setTimeout(() => setConfirmaExcluir(false), 4000);
      return;
    }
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

  return (
    <Janela onFechar={onFechar} bloquearEsc>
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

        <label className="field nome">
          Nome
          <input value={nome} onChange={(e) => mudarNome(e.target.value)} />
        </label>
        <div className="duas">
          <div className="field">
            Categoria
            <Combo opcoes={opsCat} valor={categoria} onChange={setCategoria} criar dica="Escolha ou digite" />
          </div>
          <label className="field">
            Rendimento
            <input value={rendimento} onChange={(e) => setRendimento(e.target.value)} />
          </label>
          <label className="field">
            Tempo (min)
            <input value={tempo} inputMode="numeric" onChange={(e) => setTempo(e.target.value)} />
          </label>
        </div>
        <div className="field">
          Tags
          <Combo opcoes={opsTags} valor={tags} onChange={setTags} multi criar dica="Escolha ou digite" />
        </div>

        <p className="sub">Ingredientes</p>
        <div>
          {grupos.map((g) => (
            <div className="fgrupo" key={g.k}>
              <div className="fgrupo-top">
                <input
                  className="gnome"
                  placeholder="Nome do grupo, ex.: Secos (opcional)"
                  value={g.nome}
                  onChange={(e) => mudarGrupo(g.k, (x) => ({ ...x, nome: e.target.value }))}
                />
                <button type="button" className="mini" title="Remover grupo" onClick={() => setGrupos((gs) => gs.filter((x) => x.k !== g.k))}>×</button>
              </div>
              <div className="itens">
                {g.itens.map((it) => (
                  <div className={'fing' + (it.aGosto ? ' agosto' : '')} key={it.k}>
                    <input
                      className="fq"
                      inputMode="decimal"
                      placeholder={it.aGosto ? 'sugestão' : 'qtd'}
                      title={it.aGosto ? 'Quantidade sugerida (opcional)' : ''}
                      value={it.qtd}
                      onChange={(e) => mudarIng(g.k, it.k, { qtd: e.target.value })}
                    />
                    <Combo className="fu" opcoes={opsUnidade} valor={it.unidade} onChange={(v) => mudarIng(g.k, it.k, { unidade: v })} criar dica="unidade" />
                    <Combo className="fi" opcoes={opsIng} valor={it.ingrediente} onChange={(v) => mudarIng(g.k, it.k, { ingrediente: v })} criar dica="ingrediente" />
                    <input className="fo" placeholder="obs" value={it.obs} onChange={(e) => mudarIng(g.k, it.k, { obs: e.target.value })} />
                    <label className="fg-l" title="Marque se for a gosto. A quantidade vira só uma sugestão.">
                      <input type="checkbox" checked={it.aGosto} onChange={(e) => mudarIng(g.k, it.k, { aGosto: e.target.checked })} /> a gosto
                    </label>
                    <button type="button" className="mini" title="Remover" onClick={() => mudarGrupo(g.k, (x) => ({ ...x, itens: x.itens.filter((i) => i.k !== it.k) }))}>×</button>
                  </div>
                ))}
              </div>
              <button type="button" className="addlink" onClick={() => mudarGrupo(g.k, (x) => ({ ...x, itens: [...x.itens, ingVazio()] }))}>+ Ingrediente</button>
            </div>
          ))}
        </div>
        <button type="button" className="addlink" onClick={() => setGrupos((gs) => [...gs, { k: nova(), nome: '', itens: [ingVazio(), ingVazio(), ingVazio()] }])}>
          + Grupo de ingredientes
        </button>

        <p className="sub">Modo de preparo</p>
        <p className="hint">
          Para mostrar a quantidade de um ingrediente no passo, escreva o nome dele entre chaves, ex.: {'{sal}'} → (s. ½ cc).
          Clicando num passo, os ingredientes aparecem aqui para inserir:
        </p>
        {focoPasso && nomesIng.length > 0 && (
          <div className="sugs">
            {nomesIng.map((n) => (
              <button key={n} type="button" className="chip" onMouseDown={(e) => e.preventDefault()} onClick={() => inserirNoPasso(n)}>
                {'{' + n + '}'}
              </button>
            ))}
          </div>
        )}
        <div>
          {passos.map((g) => (
            <div className="fgrupo" key={g.k}>
              <div className="fgrupo-top">
                <input
                  className="gnome"
                  placeholder="Nome do grupo, ex.: Massa (opcional)"
                  value={g.nome}
                  onChange={(e) => mudarGP(g.k, (x) => ({ ...x, nome: e.target.value }))}
                />
                <button type="button" className="mini" title="Remover grupo" onClick={() => setPassos((gs) => gs.filter((x) => x.k !== g.k))}>×</button>
              </div>
              <div className="itens">
                {g.itens.map((p) => (
                  <div className="fpasso" key={p.k}>
                    <textarea
                      placeholder="Descreva o passo"
                      value={p.passo}
                      onFocus={(e) => {
                        ultimoPasso.current = { gk: g.k, pk: p.k, el: e.target };
                        setFocoPasso(true);
                      }}
                      onChange={(e) => mudarGP(g.k, (x) => ({ ...x, itens: x.itens.map((y) => (y.k === p.k ? { ...y, passo: e.target.value } : y)) }))}
                    />
                    <button type="button" className="mini" title="Remover" onClick={() => mudarGP(g.k, (x) => ({ ...x, itens: x.itens.filter((y) => y.k !== p.k) }))}>×</button>
                  </div>
                ))}
              </div>
              <button type="button" className="addlink" onClick={() => mudarGP(g.k, (x) => ({ ...x, itens: [...x.itens, passoVazio()] }))}>+ Passo</button>
            </div>
          ))}
        </div>
        <button type="button" className="addlink" onClick={() => setPassos((gs) => [...gs, { k: nova(), nome: '', itens: [passoVazio()] }])}>
          + Grupo de passos
        </button>

        <p className="sub">Mais</p>
        <div className="duas">
          <label className="field">
            Link do Instagram
            <input value={insta} onChange={(e) => setInsta(e.target.value)} />
          </label>
          <label className="field">
            Link da foto (opcional)
            <input value={foto} onChange={(e) => setFoto(e.target.value)} />
          </label>
        </div>
        <label className="field">
          Observações
          <textarea value={obs} onChange={(e) => setObs(e.target.value)} />
        </label>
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

      <div className="sheet-foot">
        {r && (
          <button type="button" className="btn danger" onClick={excluir} disabled={!!ocupado}>
            {ocupado === 'excluindo' ? 'Excluindo…' : confirmaExcluir ? 'Clique de novo para excluir' : 'Excluir'}
          </button>
        )}
        <div className="dir">
          {erro && <span className="erro">{erro}</span>}
          <button type="button" className="btn ghost" onClick={onFechar} disabled={!!ocupado}>Cancelar</button>
          <button type="button" className="btn primary" onClick={salvar} disabled={!!ocupado}>
            {ocupado === 'salvando' ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>
    </Janela>
  );
}
