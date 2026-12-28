'use client';
/* Na receita: uma bolinha em cada ingrediente (passando o mouse ou tocando, quanto tem em casa) e uma linha no topo com o que falta. */
import { useState } from 'react';
import { Icone } from './Icone';
import { useApp } from './Provedor';
import EstoqueForm from './EstoqueForm';
import { nomeNoEstoque, textoCasa, type Casa, type Fora, type NaCozinha } from '@/lib/casa';
import { embalagemDe, EMBALAGENS, qtdEstoque, type ItemEstoque } from '@/lib/estoque';
import { chaveIng, qtdNum } from '@/lib/medidas';

export function NotaCasa({ c, nome, doce }: { c?: Casa; nome: string; doce: boolean }) {
  const { abrirConversoes } = useApp();
  const [aberta, setAberta] = useState(false);
  if (!c) return null;
  const [forte, resto] = textoCasa(c, doce);
  const usa = c.conjunto?.nome ?? c.item.ingrediente;
  const outroNome = chaveIng(usa) !== chaveIng(nome);
  const curto = (outroNome ? usa + ': ' : '') + forte + (resto ? ', ' + resto : '');
  return (
    <>
      <button type="button" className={'casa-bola ' + c.situacao} aria-expanded={aberta} aria-label={'Em casa: ' + curto} onClick={() => setAberta(!aberta)}><i aria-hidden="true" /></button>
      {/* com o mouse flutua embaixo da linha; tocando, abre no lugar */}
      <span className={'casa-det' + (aberta ? ' aberta' : '')}>
        {outroNome && usa + ': '}
        <b>{outroNome ? forte[0].toLowerCase() + forte.slice(1) : forte}</b>
        {resto && ' · ' + resto}
        {c.semPeso && <>{' · '}<button type="button" onClick={() => abrirConversoes((c.conjunto?.partes.find((p) => p.semPeso) ?? c).item.ingrediente)}>falta o peso para comparar</button></>}
      </span>
    </>
  );
}

type Nome = Pick<Fora, 'nome' | 'opcional' | 'tem'>;
const nomes = (l: Nome[]) => l.map((x) => x.nome + (x.opcional ? ' (opcional)' : '') + (x.tem ? ` (tem ${x.tem})` : '')).join(', ');

const MEDIDAS = [{ v: 'g', t: 'g' }, { v: 'ml', t: 'ml' }, { v: 'un', t: 'unidades' }];

/** Cadastro curto, na própria lista: um total, embalagens fechadas ou só "tenho". O resto fica em "Mais opções". */
function PorNoEstoque({ f, onPos, onMais }: { f: Fora; onPos: (nome: string, quanto: string) => void; onMais: (nome: string) => void }) {
  const { dados, salvarEstoque } = useApp();
  const [q, setQ] = useState('');
  const [como, setComo] = useState<string>(f.contar); // g, ml, un, nivel ou a embalagem
  const [tam, setTam] = useState('');
  const [un, setUn] = useState(f.contar === 'nivel' ? 'g' : f.contar);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const nome = nomeNoEstoque(f.nome, dados?.ingredientes ?? []);
  const emb = EMBALAGENS.some((e) => e.v === como);
  const e = embalagemDe(como);

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault();
    const n = qtdNum(q);
    const t = qtdNum(tam);
    if (como !== 'nivel' && (n == null || n <= 0)) return setErro('Digite quanto você tem.');
    if (emb && !Number.isInteger(n)) return setErro(`Digite ${e.fem ? 'quantas' : 'quantos'} ${e.varios}, sem fração. Para ${e.fem ? 'uma aberta' : 'um aberto'}, use “Mais opções”.`);
    if (emb && (t == null || t <= 0)) return setErro(`Diga quanto vem em cada ${e.um}.`);
    const unidade = emb ? un : como === 'nivel' ? 'g' : como;
    const item: ItemEstoque = {
      id: '', versao: 1, ingrediente: nome, tipo: emb ? 'embalagem' : como === 'nivel' ? 'nivel' : 'total', unidade, embalagem: emb ? como : 'caixinha',
      tamanho: emb ? t! : 1, fechadas: emb ? n! : 0, outros: [], abertaTam: null, resto: emb || como === 'nivel' ? 0 : n!, abertaEm: null, vistoEm: null,
      avisoDias: 4, duraDias: null, usarAte: null, nivel: 'tenho',
    };
    setOcupado(true);
    setErro('');
    try {
      await salvarEstoque(item);
      onPos(nome, como === 'nivel' ? '' : emb ? `${n} ${n === 1 ? e.um : e.varios} de ${qtdEstoque(t!, unidade)}` : qtdEstoque(n!, unidade));
    } catch (er) {
      setErro((er as Error).message);
      setOcupado(false);
    }
  }

  return (
    <form className="est-campo casa-por" onSubmit={salvar}>
      {como !== 'nivel' && <input inputMode="decimal" autoFocus value={q} onChange={(ev) => { setQ(ev.target.value); setErro(''); }} aria-label={`Quanto tem de ${nome}`} placeholder="Quanto" />}
      <select value={como} onChange={(ev) => { setComo(ev.target.value); setErro(''); }} aria-label="Como contar">
        {MEDIDAS.map((x) => <option key={x.v} value={x.v}>{x.t}</option>)}
        {EMBALAGENS.map((x) => <option key={x.v} value={x.v}>{x.varios} de</option>)}
        <option value="nivel">só tenho, sem contar</option>
      </select>
      {emb && (
        <span className="casa-tam">
          <input inputMode="decimal" value={tam} onChange={(ev) => { setTam(ev.target.value); setErro(''); }} aria-label={`Quanto vem em cada ${e.um}`} placeholder="Tamanho" />
          <select value={un} onChange={(ev) => setUn(ev.target.value as typeof un)} aria-label="Medida">{MEDIDAS.map((x) => <option key={x.v} value={x.v}>{x.t}</option>)}</select>
        </span>
      )}
      <button className="btn primary tiny" disabled={ocupado}>Salvar</button>
      <button type="button" className="link-alt" onClick={() => onMais(nome)}>Mais opções</button>
      {chaveIng(nome) !== chaveIng(f.nome) && <p className="casa-como">Entra no estoque como “{nome}”.</p>}
      {erro && <p className="est-erro" role="alert">{erro}</p>}
    </form>
  );
}

export function ResumoCasa({ casa, doce }: { casa: NaCozinha; doce: boolean }) {
  const { estoque, tirarEstoque } = useApp();
  const [aberto, setAberto] = useState(false);
  const [pondo, setPondo] = useState<string | null>(null);
  const [completo, setCompleto] = useState<string | null>(null); // a janela de cadastro inteira
  const [posto, setPosto] = useState<{ nome: string; quanto: string } | null>(null);
  const cs = [...casa.por.values()];
  const dos = (...s: Casa['situacao'][]): Nome[] => cs.filter((c) => s.includes(c.situacao)).map((c) => ({ nome: c.pedido, opcional: c.opcional, tem: c.outro?.ingrediente }));
  const falta = dos('falta', 'acabou');
  const acabando = dos('acabando');
  const confira = cs.filter((c) => c.semPeso).map((c) => ({ nome: c.pedido, opcional: c.opcional }));
  // na linha, só a conta do que a receita precisa mesmo
  const n = [...falta, ...casa.fora].filter((x) => !x.opcional).length;
  const itemPosto = posto && estoque.find((i) => chaveIng(i.ingrediente) === chaveIng(posto.nome));
  return (
    <div className="casa-resumo">
      <button type="button" className="casa-linha" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        <Icone nome="geladeira" tam={16} /> {n ? `Em casa: ${n === 1 ? 'falta 1 ingrediente' : `faltam ${n} ingredientes`}` : confira.length ? 'Em casa: confira se dá' : 'Tem tudo em casa'}
        <Icone nome="chevron" tam={14} />
      </button>
      {aberto && (
        <div className="casa-quadro">
          {falta.length > 0 && <p><b>Não chega:</b> {nomes(falta)}</p>}
          {confira.length > 0 && <p><b>Confira se dá:</b> {nomes(confira)}</p>}
          {acabando.length > 0 && <p><b>Acabando:</b> {nomes(acabando)}</p>}
          {casa.fora.length > 0 && (
            <>
              <p><b>Não está no estoque:</b></p>
              <ul className="casa-fora">
                {casa.fora.map((f) => (
                  <li key={f.nome}>
                    <span className="casa-nome">{f.nome}{f.opcional && <small> opcional</small>}{f.tem && <small> tem {f.tem}</small>}</span>
                    <button type="button" className={'chip' + (pondo === f.nome ? ' on' : '')} aria-expanded={pondo === f.nome} aria-label={`Tenho ${f.nome}: pôr no estoque`} onClick={() => setPondo(pondo === f.nome ? null : f.nome)}>Tenho…</button>
                    {pondo === f.nome && <PorNoEstoque f={f} onPos={(nome, quanto) => { setPosto({ nome, quanto }); setPondo(null); }} onMais={setCompleto} />}
                  </li>
                ))}
              </ul>
            </>
          )}
          {itemPosto && (
            <p role="status">
              <b>{itemPosto.ingrediente}</b> entrou no estoque{posto.quanto && ': ' + posto.quanto}. <button type="button" className="casa-link" onClick={() => { tirarEstoque(itemPosto.id); setPosto(null); }}>Desfazer</button>
            </p>
          )}
          <p className="casa-legenda">
            <span><i className="casa-ponto sobra" /> {doce ? 'tem de sobra' : 'pode abusar'}</span>
            <span><i className="casa-ponto justo" /> dá, sem exagerar</span>
            <span><i className="casa-ponto falta" /> não chega</span>
          </p>
        </div>
      )}
      {completo && <EstoqueForm item={null} nome={completo} onFechar={() => { setCompleto(null); setPondo(null); }} />}
    </div>
  );
}
