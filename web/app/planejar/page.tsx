'use client';
/*
 * Planejamento da semana (ou de um dia só): pratos por dia (ou sem dia), e a lista de compras somada,
 * com "já tenho" (guardado no aparelho) e compartilhar (WhatsApp, Notas… ou copiar).
 */
import { Icone } from '@/components/Icone';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/Provedor';
import Combo from '@/components/Combo';
import { chaveIng, fmt, qtdNum, qtdTexto } from '@/lib/medidas';
import { ehLink } from '@/lib/link';
import type { Feito } from '@/lib/tipos';
import AvisoDesfazer, { type AvisoEstoque } from '@/components/AvisoDesfazer';
import { acabou, comEstoque, comprei, embalagemDe, qtdEstoque, textoEstoque, type ItemEstoque, type LinhaLista } from '@/lib/estoque';
import {
  exportarTexto, hojeISO, inicioSemana, listaDeCompras, nomeDia, nomeSemana, somarDias,
  type Exportar, type ItemPlano,
} from '@/lib/compras';

const FATORES = [0.5, 1, 1.5, 2, 3];
const SEM_DIA = '';
const CHAVE_TENHO = 'carbinhos:tenho';
const CHAVE_MODO = 'carbinhos:modo-plano';
type Modo = 'semana' | 'dia';

export default function Planejar() {
  const { dados, medidas: M, plano, planejar, mudarPlano, tirarPlano, fiz, feitos, apagarFeito, logada, abrirLogin, estoque, mexerEstoque, trocas, lembrarTroca } = useApp();
  const hoje = hojeISO();
  const [semana, setSemana] = useState(() => inicioSemana(hojeISO()));
  const [modo, setModo] = useState<Modo>('semana');
  const [diaVisto, setDiaVisto] = useState(hojeISO);
  const [fora, setFora] = useState<string[]>([]); // dias tirados da lista de compras
  const [tenho, setTenho] = useState<Set<string>>(new Set());
  const [novo, setNovo] = useState({ receita: '', dia: SEM_DIA, fator: 1 });
  const [aviso, setAviso] = useState('');
  const [repor, setRepor] = useState<string[]>([]); // acabou no estoque e nenhum prato pede: a pessoa pôs na lista (id do item)
  const [entrou, setEntrou] = useState<AvisoEstoque | null>(null);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- lê do aparelho só depois de montar (evita diferença com o servidor)
      setTenho(new Set(JSON.parse(localStorage.getItem(CHAVE_TENHO) || '[]')));
      if (localStorage.getItem(CHAVE_MODO) === 'dia') setModo('dia');
    } catch {}
  }, []);
  const trocarModo = (m: Modo) => {
    if (m === modo) return;
    if (m === 'dia') {
      // abre no dia de hoje se ele está na semana que estava na tela; senão no começo dela
      const d = inicioSemana(hoje) === semana ? hoje : semana;
      setDiaVisto(d);
    } else setSemana(inicioSemana(diaVisto));
    setModo(m);
    try {
      localStorage.setItem(CHAVE_MODO, m);
    } catch {}
  };
  const irParaDia = (d: string) => {
    setDiaVisto(d);
    setSemana(inicioSemana(d));
  };
  const marcarTenho = (chave: string) => {
    const n = new Set(tenho);
    if (n.has(chave)) n.delete(chave);
    else n.add(chave);
    setTenho(n);
    try {
      localStorage.setItem(CHAVE_TENHO, JSON.stringify([...n]));
    } catch {}
  };
  const limparTenho = () => {
    setTenho(new Set());
    try {
      localStorage.removeItem(CHAVE_TENHO);
    } catch {}
  };

  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => somarDias(semana, i)), [semana]);
  const receita = (id: string) => dados?.receitas.find((r) => r.id === id);
  // sem dia = só pra lembrar: fica à parte da semana e fora da lista de compras
  const semDia = plano.filter((p) => p.dia == null);
  const daSemana = plano.filter((p) => p.dia != null && dias.includes(p.dia));
  const doDia = plano.filter((p) => p.dia === diaVisto);
  const naTela = modo === 'dia' ? doDia : daSemana;
  const outras = plano.length - naTela.length - semDia.length;
  const porDia = (d: string) => plano.filter((p) => (d === SEM_DIA ? p.dia == null : p.dia === d));
  // o que já foi feito continua no dia, em cinza (vem do histórico; não entra na lista de compras)
  const feitosDia = (d: string) => (logada && d !== SEM_DIA ? feitos.filter((f) => f.dia === d) : []);
  const feitosNaTela = modo === 'dia' ? feitosDia(diaVisto) : dias.flatMap(feitosDia);

  // pratos que entram na lista de compras: no modo dia, só os do dia; na semana, os dela menos os dias desmarcados
  const naLista = (modo === 'dia' ? doDia : daSemana.filter((p) => !fora.includes(p.dia!))).filter((p) => receita(p.receita));
  const pedida = dados && M ? listaDeCompras(naLista.map((p) => ({ receita: receita(p.receita)!, fator: p.fator })), dados.receitas, M) : { linhas: [], aGosto: [] };

  if (!dados || !M) return <p className="carregando">Carregando…</p>;

  // com estoque: sai o que já tem, e o resto pede só o que falta
  const { emCasa, ...lista } = comEstoque(pedida, estoque, M, hoje, dados.substituicoes, trocas);
  const naPedida = new Set([...pedida.linhas.map((l) => l.chave), ...pedida.aGosto.map((l) => l.chave), ...lista.linhas.map((l) => chaveIng(l.nome))]);
  const faltando = estoque.filter((i) => acabou(i) && !naPedida.has(chaveIng(i.ingrediente)));
  for (const i of faltando.filter((x) => repor.includes(x.id))) {
    lista.linhas.push({ chave: chaveIng(i.ingrediente), nome: i.ingrediente, qtd: '', aGosto: false, alternativas: [], origens: [], item: i, nota: 'acabou', comprar: i.tipo === 'embalagem' ? 1 : 0 });
  }

  const opcoes = [...dados.receitas]
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }))
    .map((r) => ({ v: r.id, t: r.nome || r.id }));

  const exp: Exportar = {
    titulo: 'Lista de compras · ' + (modo === 'dia' ? nomeDia(diaVisto) : 'semana de ' + nomeSemana(semana)),
    pratos: naLista.map((p) => ({ nome: receita(p.receita)!.nome, fator: p.fator, dia: p.dia })),
    lista,
    tenho,
  };

  async function compartilhar() {
    const texto = exportarTexto(exp);
    try {
      if (navigator.share) {
        await navigator.share({ title: exp.titulo, text: texto });
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(texto);
      setAviso('Lista copiada. É só colar no WhatsApp, Notas…');
    } catch {
      setAviso('Não consegui copiar.');
    }
    setTimeout(() => setAviso(''), 4000);
  }

  // dias que dá pra escolher: os da semana na tela e os próximos 14 a partir de hoje (amanhã pode ser na semana que vem)
  const amanha = somarDias(hoje, 1);
  const opcoesDia = (atual?: string | null) => {
    const s = new Set([...dias, ...Array.from({ length: 14 }, (_, i) => somarDias(hoje, i))]);
    if (atual) s.add(atual);
    return [...s].sort();
  };
  const rotuloDia = (d: string) => (d === hoje ? 'hoje, ' : d === amanha ? 'amanhã, ' : '') + nomeDia(d);
  const seletorDia = (valor: string, mudar: (d: string) => void) => (
    <select value={valor} onChange={(e) => mudar(e.target.value)} aria-label="Dia">
      <option value={SEM_DIA}>Sem dia</option>
      {opcoesDia(valor || null).map((d) => (
        <option key={d} value={d}>{rotuloDia(d)}</option>
      ))}
    </select>
  );

  const linhaPrato = (p: ItemPlano) => {
    const r = receita(p.receita);
    if (!r) return null;
    return (
      <li key={p.id} className="prato">
        {/* abre a receita já na porção planejada */}
        <Link href={'/r/' + r.id + (p.fator !== 1 ? '?x=' + p.fator : '')} className="prato-nome">{r.nome}</Link>
        <div className="prato-acoes nao-imprimir">
          <select value={p.fator} onChange={(e) => mudarPlano(p.id, { fator: +e.target.value })} aria-label="Quanto">
            {FATORES.map((f) => (
              <option key={f} value={f}>× {fmt(f)}</option>
            ))}
          </select>
          {seletorDia(p.dia ?? SEM_DIA, (d) => mudarPlano(p.id, { dia: d || null }))}
          {logada && (
            <button className="chip" onClick={() => fiz(p.receita, p.fator, p.dia && p.dia <= hoje ? p.dia : hoje, p.id)} title="Marcar como feito (vai para o histórico)">
              <Icone nome="check" /> Fiz
            </button>
          )}
          <button className="chip" onClick={() => tirarPlano(p.id)} title="Tirar do planejamento" aria-label={'Tirar ' + r.nome}>
            ×
          </button>
        </div>
        <span className="so-imprimir">{p.fator !== 1 ? '× ' + fmt(p.fator) : ''}</span>
      </li>
    );
  };

  const linhaFeito = (f: Feito) => {
    const r = receita(f.receita);
    if (!r) return null;
    return (
      <li key={'f' + f.id} className="prato feito" title="Já feito (está no histórico)">
        <Link href={'/r/' + r.id + (f.fator !== 1 ? '?x=' + f.fator : '')} className="prato-nome">{r.nome}</Link>
        <div className="prato-acoes nao-imprimir">
          <span className="feito-selo"><Icone nome="check" tam={15} /> Feito{f.fator !== 1 ? ' · × ' + fmt(f.fator) : ''}</span>
          <button
            className="chip"
            onClick={() => {
              apagarFeito(f.id);
              planejar(f.receita, f.fator, f.dia);
            }}
            title="Desfazer: tira do histórico e volta a ser um prato planejado"
          >
            Desfazer
          </button>
        </div>
      </li>
    );
  };

  const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const blocoDia = (d: string, sempre = false) => {
    const itens = porDia(d);
    const fs = feitosDia(d);
    const tem = itens.length + fs.length > 0;
    const titulo = d === SEM_DIA ? 'Sem dia' : maiuscula(nomeDia(d));
    if (!sempre && !tem && (d === SEM_DIA || d < hoje)) return null;
    if (sempre && !tem)
      return (
        <section key={d} className={'dia' + (d === hoje ? ' hoje' : '')}>
          <h4>
            {titulo}
            {d === hoje && <span className="selo">hoje</span>}
          </h4>
          <p className="hint">Nada planejado para este dia. Adicione aqui em cima.</p>
        </section>
      );
    return (
      <section key={d || 'sem'} className={'dia' + (d === hoje ? ' hoje' : '') + (tem ? '' : ' vazio-dia nao-imprimir')}>
        <h4>
          {titulo}
          {d === hoje && <span className="selo">hoje</span>}
        </h4>
        {tem ? (
          <ul>
            {itens.map(linhaPrato)}
            {fs.map(linhaFeito)}
          </ul>
        ) : (
          <p className="hint">—</p>
        )}
      </section>
    );
  };

  // o que já tenho vai pro fim; no topo fica só o que falta
  const faltaPrimeiro = (ls: LinhaLista[]) => [...ls.filter((l) => !tenho.has(l.chave)), ...ls.filter((l) => tenho.has(l.chave))];
  const chavesLista = [...lista.linhas, ...lista.aGosto].map((l) => l.chave);
  const tenhoTodos = chavesLista.length > 0 && chavesLista.every((c) => tenho.has(c));
  const marcarTodos = () => {
    const n = new Set(tenho);
    chavesLista.forEach((c) => (tenhoTodos ? n.delete(c) : n.add(c)));
    setTenho(n);
    try {
      localStorage.setItem(CHAVE_TENHO, JSON.stringify([...n]));
    } catch {}
  };

  const porNoEstoque = async (i: ItemEstoque, n: number, texto: string) => {
    if (await mexerEstoque(i.id, 'comprei', (x) => comprei(x, n))) setEntrou({ texto, antes: i });
  };

  const linhaCompra = (l: LinhaLista) => (
    <li key={l.chave} className={tenho.has(l.chave) ? 'tenho' : ''}>
      <label>
        <input type="checkbox" checked={tenho.has(l.chave)} onChange={() => marcarTenho(l.chave)} />
        <span>
          <b>{l.nome}</b>
          {l.opcional && <span className="selo-opc">opcional</span>}
          {l.qtd && <span className="q"> {l.qtd}</span>}
          {l.aGosto && l.qtd && <span className="obs"> e a gosto</span>}
          {ehLink(l.link) && (
            <a className="selo-loja" href={l.link} target="_blank" rel="noopener noreferrer" title="Ver onde comprar">
              <Icone nome="loja" tam={12} /> comprar
            </a>
          )}
          {l.alternativas.length > 0 && (
            <span className="obs">
              {' (ou '}
              {l.alternativas.map((n, i) => (
                <span key={n}>
                  {i > 0 && ' ou '}
                  {ehLink(l.linksAlt?.[n]) ? (
                    <a className="alt-loja" href={l.linksAlt![n]} target="_blank" rel="noopener noreferrer" title="Ver onde comprar">{n}</a>
                  ) : n}
                </span>
              ))}
              )
            </span>
          )}
        </span>
      </label>
      {l.item && <Comprei l={l} item={l.item} onComprou={porNoEstoque} />}
      {!tenho.has(l.chave) && l.outros?.map((o) => (
        <div key={o.id} className="comprei nao-imprimir">
          <span className="obs">em casa tem {o.ingrediente}: {textoEstoque(o).toLowerCase()}</span>
          <button type="button" className="chip" onClick={() => lembrarTroca(l.chave, o.ingrediente)} title={`Usar ${o.ingrediente} no lugar`}>Vou usar</button>
        </div>
      ))}
      {l.troca && <button type="button" className="link-alt inline nao-imprimir desfaz-troca" onClick={() => lembrarTroca(l.chave, null)}>Não vou usar {l.nome}</button>}
      {(l.origens.length > 1 || l.origens[0]?.receita.includes('›')) && (
        <details className="origens nao-imprimir">
          <summary>de onde vem</summary>
          <ul>
            {l.origens.map((o, i) => (
              <li key={i}>
                {o.receita}: {o.texto}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );

  const diasComPrato = dias.filter((d) => porDia(d).length);

  return (
    <div className="planejar">
      <div className="det-top nao-imprimir">
        <Link className="voltar" href="/"><Icone nome="voltar" /> Receitas</Link>
        {logada ? (
          <Link className="btn ghost tiny" href="/historico"><Icone nome="historico" /> Histórico</Link>
        ) : (
          <button className="btn ghost tiny" onClick={abrirLogin}>Entrar para guardar</button>
        )}
      </div>
      <p className="eyebrow">Planejamento</p>
      <h2>O que vou fazer</h2>
      {!logada && <p className="hint nao-imprimir">Sem login, o planejamento fica só neste aparelho. Entrando com o Google ele vai para a sua conta, e você pode marcar o que fez.</p>}

      <div className="adicionar nao-imprimir">
        <Combo className="add-receita" opcoes={opcoes} valor={novo.receita} onChange={(v) => setNovo({ ...novo, receita: v })} dica="Adicionar receita…" />
        {modo === 'semana' &&
          seletorDia(novo.dia, (d) => setNovo({ ...novo, dia: d }))}
        <select value={novo.fator} onChange={(e) => setNovo({ ...novo, fator: +e.target.value })} aria-label="Quanto">
          {FATORES.map((f) => (
            <option key={f} value={f}>× {fmt(f)}</option>
          ))}
        </select>
        <button
          className="btn primary tiny"
          disabled={!receita(novo.receita)}
          onClick={() => {
            planejar(novo.receita, novo.fator, modo === 'dia' ? diaVisto : novo.dia || null);
            setNovo({ ...novo, receita: '' });
          }}
        >
          + Pôr
        </button>
      </div>

      <div className="semana-nav nao-imprimir">
        <div className="modo" role="group" aria-label="Ver">
          <button className={'chip' + (modo === 'semana' ? ' on' : '')} onClick={() => trocarModo('semana')} aria-pressed={modo === 'semana'}>Semana</button>
          <button className={'chip' + (modo === 'dia' ? ' on' : '')} onClick={() => trocarModo('dia')} aria-pressed={modo === 'dia'}>Dia</button>
        </div>
        {modo === 'semana' ? (
          <div className="navega">
            <button className="chip" onClick={() => setSemana(somarDias(semana, -7))} aria-label="Semana anterior">‹</button>
            <span>Semana de {nomeSemana(semana)}</span>
            <button className="chip" onClick={() => setSemana(somarDias(semana, 7))} aria-label="Próxima semana">›</button>
            {semana !== inicioSemana(hoje) && (
              <button className="chip" onClick={() => setSemana(inicioSemana(hoje))}>Esta semana</button>
            )}
          </div>
        ) : (
          <div className="navega">
            <button className="chip" onClick={() => irParaDia(somarDias(diaVisto, -1))} aria-label="Dia anterior">‹</button>
            <span>{maiuscula(nomeDia(diaVisto))}</span>
            <button className="chip" onClick={() => irParaDia(somarDias(diaVisto, 1))} aria-label="Próximo dia">›</button>
            {diaVisto !== hoje && (
              <button className="chip" onClick={() => irParaDia(hoje)}>Hoje</button>
            )}
          </div>
        )}
      </div>

      {semDia.some((p) => receita(p.receita)) && (
        <section className="dia lembrar nao-imprimir">
          <h4>Pra lembrar · sem dia</h4>
          <p className="hint">Não entra na lista de compras. Quando escolher um dia, vai pra semana.</p>
          <ul>{semDia.map(linhaPrato)}</ul>
        </section>
      )}

      {plano.length === 0 && feitosNaTela.length === 0 ? (
        <p className="vazio">Nada planejado ainda. Abra uma receita e toque em “Planejar”, ou adicione aqui em cima.</p>
      ) : modo === 'dia' ? (
        <div className="dias um-dia">{blocoDia(diaVisto, true)}</div>
      ) : (
        <div className="dias">
          {dias.map((d) => blocoDia(d))}
        </div>
      )}
      {outras > 0 && (
        <p className="hint nao-imprimir">
          Há {outras === 1 ? 'mais 1 prato planejado' : `mais ${outras} pratos planejados`} {modo === 'dia' ? 'em outros dias' : 'em outras semanas'}.
          {modo === 'dia' && (
            <>
              {' '}
              <button className="link-alt inline" onClick={() => trocarModo('semana')}>Ver a semana</button>
            </>
          )}
        </p>
      )}

      {(naTela.length > 0 || faltando.length > 0) && (
        <>
          <h3 className="secao">Lista de compras{modo === 'dia' ? ' do dia' : ''}</h3>
          {modo === 'semana' && diasComPrato.length > 1 && (
            <div className="incluir nao-imprimir">
              <span className="hint">Incluir:</span>
              {diasComPrato.map((d) => (
                <button
                  key={d || 'sem'}
                  className={'chip' + (fora.includes(d) ? '' : ' on')}
                  onClick={() => setFora(fora.includes(d) ? fora.filter((x) => x !== d) : [...fora, d])}
                >
                  {nomeDia(d)}
                </button>
              ))}
            </div>
          )}
          {lista.linhas.length + lista.aGosto.length === 0 ? (
            <p className="hint">{emCasa.length ? 'Nada para comprar: o estoque dá conta.' : 'Nenhum ingrediente nos pratos escolhidos.'}</p>
          ) : (
            <>
              <label className="marcar-todos nao-imprimir">
                <input type="checkbox" checked={tenhoTodos} onChange={marcarTodos} /> {tenhoTodos ? 'Desmarcar todos' : 'Marcar todos (já tenho)'}
              </label>
              <ul className="compras">{faltaPrimeiro(lista.linhas).map(linhaCompra)}</ul>
              {lista.aGosto.length > 0 && (
                <>
                  <h4 className="sub-compras">A gosto</h4>
                  <ul className="compras">{faltaPrimeiro(lista.aGosto).map(linhaCompra)}</ul>
                </>
              )}
              <div className="exportar nao-imprimir">
                <button className="btn primary tiny" onClick={compartilhar}><Icone nome="compartilhar" /> Compartilhar / copiar</button>
                {tenho.size > 0 && (
                  <button className="btn ghost tiny" onClick={limparTenho}>Desmarcar “já tenho”</button>
                )}
              </div>
              <p className="hint nao-imprimir">Marque o que você já tem: fica fora do que é compartilhado. {aviso && <b className="aviso">{aviso}</b>}</p>
            </>
          )}
          {faltando.length > 0 && (
            <div className="incluir repor nao-imprimir">
              <span className="hint">Também acabou em casa:</span>
              {faltando.map((i) => (
                <button key={i.id} className={'chip' + (repor.includes(i.id) ? ' on' : '')} aria-pressed={repor.includes(i.id)} title="Pôr na lista ou tirar"
                  onClick={() => setRepor(repor.includes(i.id) ? repor.filter((x) => x !== i.id) : [...repor, i.id])}>
                  {!repor.includes(i.id) && '+ '}{i.ingrediente}
                </button>
              ))}
            </div>
          )}
          {emCasa.length > 0 && (
            <details className="em-casa nao-imprimir">
              <summary>Já tem em casa ({emCasa.length})</summary>
              <ul>
                {emCasa.map((l) => (
                  <li key={l.chave}>
                    <b>{l.nome}</b>{l.qtd && <span className="q"> {l.qtd}</span>} <span className="obs">{l.nota}</span>
                    {l.troca && <> <button type="button" className="link-alt inline" onClick={() => lembrarTroca(l.chave, null)}>Não vou usar</button></>}
                  </li>
                ))}
              </ul>
              <Link href="/estoque">Abrir o estoque</Link>
            </details>
          )}
        </>
      )}
      {entrou && <AvisoDesfazer aviso={entrou} onFechar={() => setEntrou(null)} />}
    </div>
  );
}

/** Embaixo da linha: o que tem em casa e o botão que põe a compra no estoque. */
function Comprei({ l, item: i, onComprou }: { l: LinhaLista; item: ItemEstoque; onComprou: (i: ItemEstoque, n: number, texto: string) => void }) {
  const [q, setQ] = useState<string | null>(null); // null = fechado
  const [erro, setErro] = useState('');
  const e = embalagemDe(i.embalagem);
  const emb = i.tipo === 'embalagem';
  const abrir = () => {
    setErro('');
    if (i.tipo === 'nivel') return onComprou(i, 0, i.ingrediente + ': tenho.');
    setQ(q == null ? (l.comprar ? qtdTexto(l.comprar) : '') : null);
  };
  const confirmar = (ev: React.FormEvent) => {
    ev.preventDefault();
    const n = qtdNum(q);
    if (n == null || n <= 0 || (emb && !Number.isInteger(n))) return setErro(emb ? `Digite quantos ${e.varios}, sem fração.`.replace('quantos', e.fem ? 'quantas' : 'quantos') : 'Digite uma quantidade maior que zero.');
    onComprou(i, n, `${i.ingrediente}: entrou ${emb ? `${n} ${n === 1 ? e.um : e.varios}` : qtdEstoque(n, i.unidade)}.`);
    setQ(null);
  };
  return (
    <div className="comprei nao-imprimir">
      <span className="obs">{l.nota}</span>
      <button type="button" className={'chip' + (q != null ? ' on' : '')} onClick={abrir} aria-expanded={i.tipo === 'nivel' ? undefined : q != null}>Comprei</button>
      {q != null && (
        <form className="est-campo" onSubmit={confirmar}>
          <input inputMode="decimal" autoFocus value={q} onChange={(ev) => { setQ(ev.target.value); setErro(''); }} aria-label={`Quanto comprou de ${i.ingrediente}`} placeholder="Quanto" />
          <span>{emb ? (qtdNum(q) === 1 ? e.um : e.varios) : i.unidade === 'un' ? 'unid.' : i.unidade}</span>
          <button className="btn primary tiny">Pôr no estoque</button>
          {erro && <p className="est-erro">{erro}</p>}
        </form>
      )}
    </div>
  );
}
