'use client';
import { use, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Icone } from '@/components/Icone';
import { useApp } from '@/components/Provedor';
import Foto, { instaEmbed } from '@/components/Foto';
import Comentarios from '@/components/Comentarios';
import { ehLink } from '@/lib/link';

// link para a página do produto (onde comprar): só a sacolinha, discreta
function Loja({ link }: { link?: string }) {
  if (!ehLink(link)) return null;
  let site = '';
  try { site = new URL(link).hostname.replace(/^www\./, ''); } catch { return null; }
  return (
    <a className="ico-loja" href={link} target="_blank" rel="noopener noreferrer" title={'Ver o produto em ' + site} aria-label={'Ver o produto em ' + site}>
      <Icone nome="loja" tam={14} />
    </a>
  );
}
import { Nota, NotasSoltas } from '@/components/Anotacoes';
import { casarNotas, type Alvo } from '@/lib/anotacoes';
import { NotaCasa, ResumoCasa } from '@/components/EmCasa';
import { casaDe, naCozinha } from '@/lib/casa';
import PlanejarJanela from '@/components/PlanejarJanela';
import { nomeDia } from '@/lib/compras';
import { marcarRascunho } from '@/lib/dados';
import { chaveIng, fmt, ingredientesDe, ingsDoGrupo, partesDoPasso, qtdNum, type Medidas } from '@/lib/medidas';
import { norm } from '@/lib/texto';
import { pluralIng } from '@/lib/nomeIng';
import type { Item, Nutricao, Receita, Vista } from '@/lib/tipos';
import { CAMPOS_NUTRI, temNutricao } from '@/lib/nutricao';
import { substitutos, type Substituto } from '@/lib/substituicoes';

/** Substituto escolhido como item da receita (a quantidade de `substitutos` já vem com a porção; aqui volta para 1×). */
function itemDoSub(x: Substituto, fator: number): Item {
  return { qtd: x.q == null ? null : x.q / fator, unidade: x.q == null ? '' : x.unidade, ingrediente: x.ingrediente, obs: x.obs, aGosto: false } as Item;
}

/** ⓘ ao lado do ingrediente: o que dá para usar no lugar, já na quantidade da receita (Substituições). */
function DicaSub({ it, M, vista, escolhido, escolher }: { it: Item; M: Medidas; vista: Vista; escolhido?: string; escolher?: (ing: string | null) => void }) {
  const { dados } = useApp();
  const [aberta, setAberta] = useState(false);
  const r0 = substitutos(it, vista.fator, dados?.substituicoes ?? [], M);
  // o que a receita já oferece como alternativa ("ou ½ cc de alho em pó") não se repete na dica
  const ja = new Set((it.alternativas ?? []).map((a) => norm(a.ingrediente)));
  const lista = r0.lista.filter((x) => !ja.has(norm(x.ingrediente)));
  const base = r0.base;
  if (!lista.length) return null;
  const v0: Vista = { modo: 'auto', fator: 1, alt: {} };
  const curto = (q: number | null, u: string, ing: string) => (q == null ? ing : (M.qtdLonga({ qtd: q, unidade: u, ingrediente: ing, obs: '', aGosto: false }, v0)?.texto ?? '') + ' ' + ing);
  // a quantidade já vem na porção; a medida sai no jeito mais prático (16 cc -> ⅓ xícara)
  const v1: Vista = { modo: 'auto', fator: 1, alt: {} };
  const txt = (q: number | null, u: string, ing: string) => (q == null ? ing : (M.qtdLonga({ qtd: q, unidade: u, ingrediente: ing, obs: '', aGosto: false }, v1)?.texto ?? '') + ' ' + ing);
  // genérico ("gordura"): são os tipos dele, e não um substituto; na mesma quantidade, basta o nome
  const generico = lista.every((x) => x.serve);
  const soNome = generico && lista.every((x) => x.igual);
  const opcoes = lista.map((x) => soNome ? x.ingrediente : txt(x.q, x.unidade, x.ingrediente) + (x.obs ? ' (' + x.obs + ')' : '')).join(' ou ');
  const texto = generico ? 'Pode ser ' + (soNome ? opcoes.replace(/ ou (?=.* ou )/g, ', ') : opcoes) + '.' : (base ? 'Para ' + txt(base.qtd, base.unidade, base.ing) + ', use ' : 'No lugar, use ') + opcoes + '.';
  return (
    <>
      <button type="button" className="ia-info sub-info" title={texto} aria-label="O que usar no lugar" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
        <Icone nome="info" />
      </button>
      {aberta && !escolher && <span className="sub-aviso">{texto}</span>}
      {aberta && escolher && (
        // logada: cada opção vira um botão e a escolhida entra no lugar, na lista e nos passos (bom para imprimir)
        <span className="sub-aviso sub-escolha">
          {generico ? 'Pode ser: ' : base ? 'Para ' + curto(base.qtd, base.unidade, base.ing) + ', use: ' : 'Usar no lugar: '}
          {escolhido && (
            <button type="button" className="sub-opc" onClick={() => { escolher(null); setAberta(false); }}>
              {it.ingrediente} (original)
            </button>
          )}
          {lista.map((x) => (
            <button type="button" key={x.ingrediente} className={'sub-opc' + (norm(x.ingrediente) === escolhido ? ' on' : '')}
              aria-pressed={norm(x.ingrediente) === escolhido} onClick={() => { escolher(x.ingrediente); setAberta(false); }}>
              {soNome ? x.ingrediente : curto(x.q, x.unidade, x.ingrediente)}{x.obs ? ' (' + x.obs + ')' : ''}
            </button>
          ))}
        </span>
      )}
    </>
  );
}

/** Receita ligada a um ingrediente, aberta dentro da receita que usa (sem sair dela). */
function SubReceita({ r, M, vista, nota }: { r: Receita; M: Medidas; vista: Vista; nota: (it: Item) => React.ReactNode }) {
  // acompanha a porção e as medidas do prato; as trocas feitas aqui (tocar na quantidade) valem só dentro do quadro
  const { dados, logada } = useApp();
  const [trocas, setTrocas] = useState<Record<string, string>>({});
  // logada: o que foi escolhido no ⓘ (substituição) também vale só dentro do quadro
  const [escolhas, setEscolhas] = useState<Record<string, string>>({});
  const v: Vista = { modo: vista.modo, fator: vista.fator, alt: { ...vista.alt, ...trocas } };
  const vAuto: Vista = { ...v, modo: v.modo === 'original' ? 'auto' : v.modo };
  const trocado = (it: Item): Item | null => {
    const nome = logada ? escolhas[norm(it.ingrediente)] : undefined;
    if (!nome) return null;
    const x = substitutos(it, v.fator, dados?.substituicoes ?? [], M).lista.find((s) => norm(s.ingrediente) === nome);
    return x ? itemDoSub(x, v.fator) : null;
  };
  const dica = (it: Item) => (
    <DicaSub it={it} M={M} vista={v} escolhido={logada ? escolhas[norm(it.ingrediente)] : undefined}
      escolher={logada ? (ing) => {
        const t = { ...escolhas };
        if (ing) t[norm(it.ingrediente)] = norm(ing);
        else delete t[norm(it.ingrediente)];
        setEscolhas(t);
      } : undefined} />
  );
  const ings = ingredientesDe(r.grupos);
  const meta = [r.rendimento, r.tempo ? r.tempo + ' min' : ''].filter(Boolean).join(' · ');
  const trocar = (it: Item, vv: Vista = v) => {
    const ms = M.medidasPossiveis(it);
    const atual = M.converter(qtdNum(it.qtd)! * vv.fator, it.unidade, it.ingrediente, vv).u;
    setTrocas({ ...trocas, [norm(it.ingrediente)]: ms[(ms.indexOf(atual) + 1) % ms.length] });
  };
  const linha = (it: Item, i: number) => {
    const sub = trocado(it);
    if (sub) {
      const qs = M.qtdLonga(sub, vAuto);
      return (
        <li key={i}>
          {qs && (M.medidasPossiveis(sub).length > 1 ? (
            <button className="qbtn" onClick={() => trocar(sub, vAuto)} title="Toque para ver em outra medida">{qs.texto}</button>
          ) : <span className="q">{qs.texto}</span>)}{' '}
          {sub.ingrediente}{it.opcional && <span className="selo-opc">opcional</span>}
          {sub.obs && <span className="obs"> ({sub.obs})</span>}
          <span className="obs sub-orig"> (no lugar de {it.ingrediente})</span>
          {dica(it)}
        </li>
      );
    }
    const q = M.qtdLonga(it, v);
    // como na receita principal: a quantidade da alternativa só aparece se for diferente
    const alt = (it.alternativas ?? [])
      .map((a, k) => {
        const mesma = String(a.qtd ?? '') === String(it.qtd ?? '') && a.unidade === it.unidade;
        const qa = mesma ? null : M.qtdLonga(a, v);
        return <span key={k}>{' ou ' + (qa ? qa.texto + ' ' : '') + a.ingrediente}<Loja link={a.link} /></span>;
      });
    const qt = q ? (
      qtdNum(it.qtd) != null && M.medidasPossiveis(it).length > 1 ? (
        <button className={'qbtn' + (q.u !== it.unidade ? ' trocado' : '')} onClick={() => trocar(it)} title="Toque para ver em outra medida">
          {q.texto}
        </button>
      ) : (
        <span className="q">{q.texto}</span>
      )
    ) : null;
    return (
      <li key={i}>
        {it.aGosto ? <>{it.ingrediente} <span className="q">a gosto</span>{qt && <span className="obs"> (sugestão: {qt})</span>}</> : <>{qt} {it.ingrediente}</>}
        {it.opcional && <span className="selo-opc">opcional</span>}
        <Loja link={it.link} />
        {it.obs && <span className="obs"> ({it.obs})</span>}
        {alt}
        {dica(it)}
        {nota(it)}
      </li>
    );
  };
  return (
    <div className="sub-rec">
      <h5>
        {r.nome}
        <Link className="link" href={'/r/' + r.id}>abrir receita <Icone nome="seguir" tam={14} /></Link>
      </h5>
      {meta && <div className="meta">{meta}</div>}
      {r.grupos.map((g, gi) => (
        <div key={'g' + gi}>
          <h6>{g.nome || 'Ingredientes'}</h6>
          <ul>{g.itens.map(linha)}</ul>
        </div>
      ))}
      {r.passos.map((g, gi) => (
        <div key={'p' + gi}>
          <h6>{g.nome || 'Modo de preparo'}</h6>
          <ol>
            {g.itens.map((p, pi) => (
              <li key={pi}>
                {partesDoPasso(p.passo, ings, (it) => { const sub = trocado(it); return sub ? M.qtdCurta(sub, vAuto) + ' de ' + sub.ingrediente : M.qtdCurta(it, v); }, ingsDoGrupo(r.grupos, g.nome)).map((parte, k) =>
                  'texto' in parte ? parte.texto : <span className="qp" key={k}>{parte.qtd}</span>,
                )}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

/** Linha discreta embaixo do rendimento/tempo; o (i) avisa que são estimativas feitas por IA (no celular, abre com um toque). */
function LinhaNutri({ n }: { n: Nutricao }) {
  const [aviso, setAviso] = useState(false);
  const txt = 'Valores estimados por IA: servem de referência, não foram medidos.';
  const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const partes = CAMPOS_NUTRI.filter((c) => n[c.k] != null).map((c) => (c.k === 'kcal' ? num(n.kcal!) + ' kcal' : num(n[c.k]!) + ' g ' + c.curto));
  return (
    <div className="nutri-linha">
      <span>{n.porcao || 'por porção'}: {partes.join(' · ')}</span>
      <button type="button" className="ia-info" title={txt} aria-label="Sobre estes valores" aria-expanded={aviso} onClick={() => setAviso(!aviso)}>
        <Icone nome="info" />
      </button>
      {aviso && <span className="ia-aviso">{txt}</span>}
    </div>
  );
}

export default function PaginaReceita({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { dados, medidas: M, dona, favoritar, abrirForm, meus, minhaFavorita, votar, logada, plano, feitos, abrirLogin, anterior, estoque, trocas: costume, original, anotacoes } = useApp();
  const router = useRouter();
  const [anotando, setAnotando] = useState(false); // mostra o lápis em cada linha
  const [semAjustes, setSemAjustes] = useState(false); // vendo como está no caderno
  const [janela, setJanela] = useState<'planejar' | 'fiz' | null>(null);
  // vindo do planejamento/histórico (?x=2): abre já na porção planejada
  const xUrl = Number(useSearchParams().get('x'));
  const fatorUrl = xUrl > 0 && xUrl <= 10 ? xUrl : 1;
  const [vista, setVista] = useState<Vista>({ modo: 'original', fator: fatorUrl, alt: {} });
  const [fatorVisto, setFatorVisto] = useState(fatorUrl);
  if (fatorVisto !== fatorUrl) {
    setFatorVisto(fatorUrl);
    setVista((v) => ({ ...v, fator: fatorUrl }));
  }
  const [trocas, setTrocas] = useState<Record<string, string>>({}); // ingrediente normalizado -> substituto escolhido (logada)
  const [abertas, setAbertas] = useState<string[]>([]); // quadros de receita ligada abertos (por ingrediente)
  const [fechados, setFechados] = useState<string[]>([]); // grupos recolhidos ('i0', 'p1'...), para quem está cozinhando
  // o nome da receita aparece na barra grudada quando o título rola para fora da tela
  // (confere a cada rolagem onde está o título: simples e não depende da ordem em que a página carrega)
  const [rolou, setRolou] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const ver = () => {
      const h = titulo.current;
      setRolou(!!h && h.getBoundingClientRect().bottom < 120);
    };
    ver();
    addEventListener('scroll', ver, { passive: true });
    addEventListener('resize', ver);
    return () => {
      removeEventListener('scroll', ver);
      removeEventListener('resize', ver);
    };
  }, [id]);

  if (!dados || !M) return <p className="carregando">Carregando…</p>;
  const rid = decodeURIComponent(id);
  const doCaderno = original(rid);
  const r = semAjustes ? doCaderno : dados.receitas.find((x) => x.id === rid);
  if (!r || !doCaderno)
    return (
      <div className="vazio">
        Receita não encontrada. <Link href="/">Ver todas</Link>
      </div>
    );

  const notas = casarNotas(doCaderno, anotacoes);
  const temAjuste = [...notas.ing.values()].some((n) => n.qtd != null);
  const alvoGeral: Alvo = { tipo: 'geral', grupo: '', ref: '', ordem: 0 };
  const notaIng = (gi: number, i: number) => {
    const it = doCaderno.grupos[gi].itens[i];
    return dona && <Nota receita={rid} alvo={{ tipo: 'ingrediente', grupo: doCaderno.grupos[gi].nome, ref: it.ingrediente, ordem: i }} nota={notas.ing.get(gi + ':' + i)} item={it} vista={vista} lapis={anotando} original={semAjustes} />;
  };
  const notaPasso = (gi: number, i: number) =>
    dona && <Nota receita={rid} alvo={{ tipo: 'passo', grupo: doCaderno.passos[gi].nome, ref: doCaderno.passos[gi].itens[i].passo, ordem: i }} nota={notas.passo.get(gi + ':' + i)} vista={vista} lapis={anotando} original={semAjustes} />;

  const meta = [r.rendimento, r.tempo ? r.tempo + ' min' : ''].filter(Boolean).join(' · ');
  const ings = ingredientesDe(r.grupos);
  const noPlano = plano.filter((p) => p.receita === r.id).length;
  const meusFeitos = feitos.filter((f) => f.receita === r.id); // já vem do mais recente
  const modos: [string, string][] = [
    ['original', 'como na receita'],
    ['auto', 'mais prático'],
    ...(['xicara', 'colher_sopa', 'colher_cha', 'ml'].filter((k) => M.ML[k]).map((k) => [k, 'tudo em ' + M.nomeU(k, 2)]) as [string, string][]),
    ...(M.GR.g ? ([['g', 'tudo em gramas (peso)']] as [string, string][]) : []),
  ];

  // quanto tem em casa de cada um (só com estoque cadastrado), já com a porção e o que escolheu no ⓘ
  const escolhas = logada ? Object.fromEntries(Object.entries(trocas).map(([k, v]) => [chaveIng(k), v])) : undefined;
  const casa = dona && estoque.length ? naCozinha(r, vista.fator, dados.receitas, estoque, M, dados.substituicoes, escolhas, costume) : null;
  const doce = chaveIng(r.categoria) === 'doce';
  const notaCasa = (it: Item, nome = it.ingrediente) => (casa ? <NotaCasa c={casaDe(casa, it.ingrediente)} nome={nome} doce={doce} /> : null);

  const ligada = (it?: Item) => (it?.receita ? dados.receitas.find((x) => x.id === it.receita) : undefined);
  const alternar = (k: string) => setAbertas((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]));
  // "3 ovos", "2 claras": o nome fica no singular e ganha plural quando é contado em unidades
  const nomeQ = (it: Item) => (!it.unidade || it.unidade === 'un' ? pluralIng(it.ingrediente, qtdNum(it.qtd) == null ? null : qtdNum(it.qtd)! * vista.fator) : it.ingrediente);
  const nomeLigado = (it: Item, k: string) => {
    const sub = ligada(it);
    if (!sub) return nomeQ(it);
    return (
      <button className={'lig' + (abertas.includes(k) ? ' aberta' : '')} onClick={() => alternar(k)} title={'Ver como fazer: ' + sub.nome}>
        {nomeQ(it)}
      </button>
    );
  };
  const quadro = (it: Item | undefined, k: string) => {
    const sub = ligada(it);
    return sub && abertas.includes(k) ? <SubReceita r={sub} M={M} vista={vista} nota={notaCasa} /> : null;
  };

  // grupos com nome podem ser recolhidos (um a um ou todos de uma vez)
  const virar = (k: string) => setFechados((f) => (f.includes(k) ? f.filter((x) => x !== k) : [...f, k]));
  function cabecaGrupo(nome: string, k: string, n: number, um: string, varios: string) {
    const fechado = fechados.includes(k);
    return (
      <h4>
        <button type="button" className={'gvirar' + (fechado ? ' fechado' : '')} aria-expanded={!fechado} onClick={() => virar(k)}>
          <Icone nome="seta" tam={16} />
          {nome}
          {fechado && <span className="gconta">{n} {n === 1 ? um : varios}</span>}
        </button>
      </h4>
    );
  }
  function tituloSecao(titulo: string, ks: string[]) {
    if (ks.length < 2) return <h3 className="secao">{titulo}</h3>;
    const todosFechados = ks.every((k) => fechados.includes(k));
    return (
      <h3 className="secao com-acao">
        {titulo}
        <button
          type="button"
          className="todos"
          onClick={() => setFechados((f) => (todosFechados ? f.filter((x) => !ks.includes(x)) : [...new Set([...f, ...ks])]))}
        >
          {todosFechados ? 'Abrir todos' : 'Fechar todos'}
        </button>
      </h3>
    );
  }
  const chaves = (pre: string, gs: { nome?: string }[]) => gs.flatMap((g, i) => (g.nome ? [pre + i] : []));

  /** Clicar na quantidade passa para a próxima medida possível daquele ingrediente. */
  function trocarMedida(it: Item) {
    const ms = M!.medidasPossiveis(it);
    const atual = M!.converter(qtdNum(it.qtd)! * vista.fator, it.unidade, it.ingrediente, vista).u;
    const prox = ms[(ms.indexOf(atual) + 1) % ms.length];
    const chave = norm(it.ingrediente);
    const alt = { ...vista.alt };
    if (prox === it.unidade && vista.modo === 'original') delete alt[chave];
    else alt[chave] = prox;
    setVista({ ...vista, alt });
  }

  /** O substituto que a pessoa escolheu para este ingrediente, já como item (ou null). */
  function trocado(it: Item): Item | null {
    const nome = logada ? trocas[norm(it.ingrediente)] : undefined;
    if (!nome) return null;
    const x = substitutos(it, vista.fator, dados?.substituicoes ?? [], M!).lista.find((s) => norm(s.ingrediente) === nome);
    return x ? itemDoSub(x, vista.fator) : null;
  }
  // o substituto vem na unidade da linha de substituição (colher de chá): sai na medida mais prática,
  // a não ser que a pessoa tenha escolhido uma medida para tudo ou tocado na quantidade dele
  const vAuto: Vista = { modo: vista.modo === 'original' ? 'auto' : vista.modo, fator: vista.fator, alt: vista.alt };
  function trocarMedidaSub(sub: Item) {
    const ms = M!.medidasPossiveis(sub);
    const atual = M!.converter(qtdNum(sub.qtd)! * vista.fator, sub.unidade, sub.ingrediente, vAuto).u;
    setVista({ ...vista, alt: { ...vista.alt, [norm(sub.ingrediente)]: ms[(ms.indexOf(atual) + 1) % ms.length] } });
  }
  const dica = (it: Item) => (
    <DicaSub it={it} M={M!} vista={vista} escolhido={logada ? trocas[norm(it.ingrediente)] : undefined}
      escolher={logada ? (ing) => {
        const t = { ...trocas };
        if (ing) t[norm(it.ingrediente)] = norm(ing);
        else delete t[norm(it.ingrediente)];
        setTrocas(t);
      } : undefined} />
  );

  function linhaIngrediente(it: Item, i: number, gi: number) {
    const k = 'i:' + gi + ':' + i;
    const sub = trocado(it);
    if (sub) {
      const qs = M!.qtdLonga(sub, vAuto);
      return (
        <li key={i}>
          {qs && (M!.medidasPossiveis(sub).length > 1 ? (
            <button className="qbtn" onClick={() => trocarMedidaSub(sub)} title="Toque para ver em outra medida">{qs.texto}</button>
          ) : <span className="q">{qs.texto}</span>)}{' '}
          {sub.ingrediente}{it.opcional && <span className="selo-opc">opcional</span>}
          {sub.obs && <span className="obs"> ({sub.obs})</span>}
          <span className="obs sub-orig"> (no lugar de {it.ingrediente})</span>
          {dica(it)}
          {notaCasa(it, sub.ingrediente)}
          {notaIng(gi, i)}
        </li>
      );
    }
    const q = M!.qtdLonga(it, vista);
    const podeTrocar = qtdNum(it.qtd) != null && M!.medidasPossiveis(it).length > 1;
    const qt = q ? (
      podeTrocar ? (
        <button className={'qbtn' + (q.u !== it.unidade ? ' trocado' : '')} onClick={() => trocarMedida(it)} title="Toque para ver em outra medida">
          {q.texto}
        </button>
      ) : (
        <span className="q">{q.texto}</span>
      )
    ) : null;
    const obs = it.obs ? <span className="obs"> ({it.obs})</span> : null;
    // alternativas: "ou gordura de bacon"; a quantidade só aparece se for diferente da do principal
    const alt = (it.alternativas ?? []).map((a, k) => {
      const mesma = String(a.qtd ?? '') === String(it.qtd ?? '') && a.unidade === it.unidade;
      const qa = mesma ? null : M!.qtdLonga(a, vista);
      return (
        <span className="alt" key={k}>
          {' '}ou {qa && <span className="q">{qa.texto}</span>} {a.ingrediente}<Loja link={a.link} />
          {a.obs && <span className="obs"> ({a.obs})</span>}
        </span>
      );
    });
    const opc = <>{it.opcional && <span className="selo-opc">opcional</span>}<Loja link={it.link} /></>;
    if (it.aGosto)
      return (
        <li key={i}>
          {nomeLigado(it, k)} <span className="q">a gosto</span>{opc}
          {qt && qtdNum(it.qtd) != null && <span className="obs"> (sugestão: {qt})</span>}
          {obs}
          {alt}
          {dica(it)}
          {!ligada(it) && notaCasa(it)}
          {notaIng(gi, i)}
          {quadro(it, k)}
        </li>
      );
    return (
      <li key={i}>
        {qt} {nomeLigado(it, k)}{opc}
        {obs}
        {alt}
        {dica(it)}
        {!ligada(it) && notaCasa(it)}
        {notaIng(gi, i)}
        {quadro(it, k)}
      </li>
    );
  }

  const e = instaEmbed(r.insta);

  return (
    <div className="det">
      <div className={'det-top' + (rolou ? ' rolou' : '')}>
        {/* volta para onde estava (outra receita, a lista com os filtros…); se abriu direto aqui, vai para a lista */}
        <Link className="voltar" href={anterior ?? '/'} aria-label={anterior && anterior !== '/' ? 'Voltar' : 'Voltar para as receitas'}
          onClick={(e) => { if (anterior) { e.preventDefault(); router.back(); } }}>
          <Icone nome="voltar" /><span className="rot-voltar" hidden={!!r.categoria}>{anterior && anterior !== '/' ? 'Voltar' : 'Receitas'}</span>
        </Link>
        {/* parada: a categoria ocupa a linha (sem um vão entre o voltar e os botões); rolando: o nome da receita */}
        <span className="det-meio">
          {r.categoria && <span className="eyebrow det-cat" aria-hidden={rolou}>{r.categoria}</span>}
          <span className="det-titulo" aria-hidden={!rolou}>{r.nome || r.id}</span>
        </span>
        {dona && (
          <div className="det-acoes">
            <button className={'ibtn' + (r.favorita ? ' on' : '')} onClick={() => favoritar(r.id)} aria-pressed={r.favorita}
              aria-label={r.favorita ? 'Tirar dos destaques' : 'Destacar'} title={r.favorita ? 'Em destaque na página inicial (clique para tirar)' : 'Destacar: aparece no topo da página inicial para todo mundo'}>
              <Icone nome="estrela" cheio={r.favorita} />
            </button>
            <button className="ibtn forte" onClick={() => abrirForm(r)} aria-label="Editar" title="Editar">
              <Icone nome="editar" />
            </button>
          </div>
        )}
      </div>
      {r.rascunho && <FaixaRascunho id={r.id} />}
      <h2 ref={titulo}>{r.nome || r.id}</h2>
      {meta && <div className="meta">{meta}</div>}
      {temNutricao(r.nutricao) && <LinhaNutri n={r.nutricao} />}
      {r.tags.length > 0 && (
        <div className="tags">
          {r.tags.map((t) => (
            <span className="tag" key={t}>{t}</span>
          ))}
        </div>
      )}
      <div className="reacoes">
        <button className={'reacao' + (meus.favoritas.has(r.id) ? ' on' : '')} onClick={() => minhaFavorita(r.id)} aria-pressed={meus.favoritas.has(r.id)}>
          <Icone nome="coracao" cheio={meus.favoritas.has(r.id)} />
          {meus.favoritas.has(r.id) ? 'Nas favoritas' : 'Favoritar'}
        </button>
        <span className="votos" role="group" aria-label="Votar">
          <button className={'reacao' + (meus.votos[r.id] === 1 ? ' on' : '')} onClick={() => votar(r.id, 1)} aria-pressed={meus.votos[r.id] === 1} title="Gostei">
            <Icone nome="gostei" /> <span className="n">{dados.votos[r.id]?.likes ?? 0}</span>
          </button>
          <button className={'reacao' + (meus.votos[r.id] === -1 ? ' on' : '')} onClick={() => votar(r.id, -1)} aria-pressed={meus.votos[r.id] === -1} title="Não gostei">
            <Icone nome="naoGostei" /> <span className="n">{dados.votos[r.id]?.dislikes ?? 0}</span>
          </button>
        </span>
        <button className="reacao" onClick={() => setJanela('planejar')} title="Pôr no planejamento e na lista de compras">
          <Icone nome="calendario" /> Planejar{noPlano ? ` (${noPlano} no plano)` : ''}
        </button>
        <button className="reacao" onClick={() => (logada ? setJanela('fiz') : abrirLogin())} title="Guardar no seu histórico">
          <Icone nome="check" /> Fiz
        </button>
        {dona && (
          <button className={'reacao' + (anotando ? ' on' : '')} onClick={() => setAnotando(!anotando)} aria-pressed={anotando} title="Suas quantidades e lembretes: só você vê">
            <Icone nome="nota" /> {anotando ? 'Pronto' : 'Anotar'}
          </button>
        )}
      </div>
      {dona && (anotando || notas.geral) && (
        <div className="notas-topo">
          {anotando && <p className="hint nao-imprimir">Toque no lápis de um ingrediente ou passo. Só você vê; a receita do caderno não muda.</p>}
          <Nota receita={rid} alvo={alvoGeral} nota={notas.geral} vista={vista} lapis={anotando} original={semAjustes} chamada="Anotar sobre a receita toda" />
        </div>
      )}
      {meusFeitos.length > 0 && (
        <p className="fiz-info">
          Você fez {meusFeitos.length === 1 ? '1 vez' : meusFeitos.length + ' vezes'} · a última em {nomeDia(meusFeitos[0].dia)}.{' '}
          <Link className="link" href="/historico">Ver histórico</Link>
        </p>
      )}
      {janela && <PlanejarJanela receita={r} modo={janela} fatorInicial={vista.fator} trocas={escolhas} onFechar={() => setJanela(null)} />}
      {r.foto && <Foto r={{ ...r, insta: '' }} classe="foto-grande" />}

      <div className="barra">
        <label>
          Medidas
          <select value={vista.modo} onChange={(ev) => setVista({ ...vista, modo: ev.target.value, alt: {} })}>
            {modos.map(([v, t]) => (
              <option key={v} value={v}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Porção
          <select value={vista.fator} onChange={(ev) => setVista({ ...vista, fator: +ev.target.value })}>
            {[...new Set([0.5, 1, 1.5, 2, 3, vista.fator])].sort((a, b) => a - b).map((x) => (
              <option key={x} value={x}>× {fmt(x)}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="dica">Toque numa quantidade sublinhada para ver em outra medida.</p>

      <div className="colunas">
      {r.grupos.length > 0 && (
        <section>
          {tituloSecao('Ingredientes', chaves('i', r.grupos))}
          {temAjuste && (
            <p className="com-ajustes">
              {semAjustes ? 'Como está no caderno.' : 'Com as suas quantidades.'}{' '}
              <button type="button" className="link-alt inline nao-imprimir" onClick={() => setSemAjustes(!semAjustes)}>{semAjustes ? 'Ver com as minhas' : 'Ver a original'}</button>
            </p>
          )}
          {casa && <ResumoCasa casa={casa} doce={doce} />}
          {/* tela larga: um grupo por coluna (até 2 no tablet, 3 no computador); grupo único e longo vira 2 colunas */}
          <div
            className={'grupos ings' + (r.grupos.length === 1 && r.grupos[0].itens.length > 6 ? ' um' : '')}
            style={{ '--n2': Math.min(r.grupos.length, 2), '--n3': Math.min(r.grupos.length, 3) } as React.CSSProperties}
          >
            {r.grupos.map((g, gi) => (
              <div className="grupo" key={gi}>
                {g.nome && cabecaGrupo(g.nome, 'i' + gi, g.itens.length, 'ingrediente', 'ingredientes')}
                {!fechados.includes('i' + gi) && <ul>{g.itens.map((it, i) => linhaIngrediente(it, i, gi))}</ul>}
              </div>
            ))}
          </div>
        </section>
      )}

      {r.passos.length > 0 && (
        <section>
          {tituloSecao('Modo de preparo', chaves('p', r.passos))}
          <div className="grupos">
            {r.passos.map((g, gi) => (
              <div className="grupo" key={gi}>
                {g.nome && cabecaGrupo(g.nome, 'p' + gi, g.itens.length, 'passo', 'passos')}
                {!fechados.includes('p' + gi) && (
                <ol>
                  {g.itens.map((p, pi) => (
                    <li key={pi}>
                      {partesDoPasso(p.passo, ings, (it) => { const sub = trocado(it); return sub ? M.qtdCurta(sub, vAuto) + ' de ' + sub.ingrediente : M.qtdCurta(it, vista); }, ingsDoGrupo(r.grupos, g.nome)).map((parte, k) =>
                        'texto' in parte ? parte.texto : <span className="qp" key={k}>{parte.qtd}</span>,
                      )}
                      {notaPasso(gi, pi)}
                    </li>
                  ))}
                </ol>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      </div>

      {r.obs && (
        <>
          <h3 className="secao">Observações</h3>
          <p className="notas">{r.obs}</p>
        </>
      )}

      {e ? (
        <>
          <h3 className="secao">No Instagram</h3>
          <div className="insta">
            <iframe src={e} loading="lazy" scrolling="no" title={'Post de ' + r.nome} />
            <a className="link" href={r.insta} target="_blank" rel="noopener">Abrir no Instagram <Icone nome="externo" tam={14} /></a>
          </div>
        </>
      ) : (
        r.insta && (
          <p style={{ marginTop: 20 }}>
            <a className="link" href={r.insta} target="_blank" rel="noopener">Ver vídeo <Icone nome="externo" tam={14} /></a>
          </p>
        )
      )}
      <NotasSoltas notas={notas.soltas} />
      <Comentarios receita={r.id} />
    </div>
  );
}

/** Receita em rascunho: só a dona vê. Publicar deixa visível para todo mundo. */
function FaixaRascunho({ id }: { id: string }) {
  const { recarregar } = useApp();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  return (
    <div className="faixa-rascunho">
      <span><Icone nome="nota" /> <b>Rascunho</b>: só você vê. Confira (e edite) antes de publicar.</span>
      {erro && <b className="erro">{erro}</b>}
      <button
        className="btn primary tiny"
        disabled={ocupado}
        onClick={async () => {
          setOcupado(true);
          setErro('');
          try {
            await marcarRascunho(id, false);
            await recarregar();
          } catch (e) {
            setErro((e as Error).message);
          }
          setOcupado(false);
        }}
      >
        {ocupado ? 'Publicando…' : 'Publicar'}
      </button>
    </div>
  );
}
