'use client';
/*
 * Anotações pessoais na receita. O botão "Anotar" mostra um lápis em cada ingrediente e passo;
 * o que já foi anotado aparece sempre, embaixo da linha, e tocar nele abre para mudar.
 */
import { useState } from 'react';
import { Icone } from './Icone';
import { useApp } from './Provedor';
import { ehIgual, type Alvo, type Anotacao } from '@/lib/anotacoes';
import { paraCampo, qtdNum } from '@/lib/medidas';
import type { Item, Vista } from '@/lib/tipos';

type Props = {
  receita: string;
  alvo: Alvo;
  nota?: Anotacao;
  item?: Item; // ingrediente como está no caderno
  vista: Vista;
  lapis: boolean; // modo "Anotar" ligado
  original: boolean; // vendo a receita sem os ajustes
  chamada?: string; // texto do botão, em vez do lápis
};

export function Nota({ receita, alvo, nota, item, vista, lapis, original, chamada }: Props) {
  const { medidas: M } = useApp();
  const [aberta, setAberta] = useState(false);
  if (aberta) return <Campos receita={receita} alvo={alvo} nota={nota} item={item} fator={vista.fator} onFechar={() => setAberta(false)} />;
  if (!nota)
    return !lapis ? null : chamada ? (
      <button type="button" className="nota-nova" onClick={() => setAberta(true)}><Icone nome="editar" tam={14} /> {chamada}</button>
    ) : (
      <button type="button" className="nota-lapis" onClick={() => setAberta(true)} aria-label={'Anotar em: ' + alvo.ref.slice(0, 60)} title="Anotar aqui"><Icone nome="editar" tam={15} /></button>
    );
  // o ajuste já está na quantidade da linha: aqui fica como era (ou, vendo a original, quanto a pessoa usa)
  let conta = '';
  if (nota.qtd != null && item && M) {
    const longa = (it: Item) => M.qtdLonga(it, { ...vista, alt: {} })?.texto ?? '';
    conta = original ? 'eu uso ' + longa({ ...item, qtd: nota.qtd, unidade: nota.unidade, aGosto: false }) : 'na receita: ' + ((!item.aGosto && longa(item)) || 'a gosto');
  }
  return (
    <button type="button" className={'minha-nota' + (alvo.tipo === 'geral' ? ' geral' : '')} onClick={() => setAberta(true)} title="Mudar a anotação">
      <Icone nome="editar" tam={13} />
      <span>{nota.texto}{conta && <small>{nota.texto && ' · '}{conta}</small>}</span>
    </button>
  );
}

function Campos({ receita, alvo, nota, item, fator, onFechar }: { receita: string; alvo: Alvo; nota?: Anotacao; item?: Item; fator: number; onFechar: () => void }) {
  const { dados, medidas: M, anotar, desanotar } = useApp();
  const [q, setQ] = useState(nota?.qtd != null ? paraCampo(nota.qtd) : '');
  const [un, setUn] = useState(nota?.qtd != null ? nota.unidade || 'un' : item?.unidade || (item?.aGosto ? 'colher_cha' : 'un'));
  const [texto, setTexto] = useState(nota?.texto ?? '');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const fazer = async (f: () => Promise<void>) => {
    setOcupado(true);
    setErro('');
    try {
      await f();
      onFechar();
    } catch (e) {
      setErro((e as Error).message);
      setOcupado(false);
    }
  };
  const salvar = (ev: React.FormEvent) => {
    ev.preventDefault();
    const n = q.trim() ? qtdNum(q) : null;
    if (q.trim() && (n == null || n <= 0)) return setErro('Confira a quantidade: use um número, como 1, 1/2 ou 0,5.');
    const qtd = n != null && item && !ehIgual(item, n, un) ? n : null;
    if (qtd == null && !texto.trim()) {
      if (nota) return fazer(() => desanotar(nota.id)); // apagou tudo
      return setErro(n != null ? 'Esta já é a quantidade da receita.' : item ? 'Escreva algo ou mude a quantidade.' : 'Escreva a anotação.');
    }
    fazer(() => anotar({ ...alvo, id: nota?.id ?? '', receita, qtd, unidade: qtd == null ? '' : un, texto: texto.trim() }));
  };
  const naReceita = item && M ? (!item.aGosto && M.qtdLonga(item, { modo: 'original', fator: 1, alt: {} })?.texto) || 'a gosto' : '';
  return (
    <form className="nota-campos nao-imprimir" onSubmit={salvar}>
      {item && (
        <div className="nota-qtd">
          <label>Eu uso
            <input inputMode="text" value={q} onChange={(e) => { setQ(e.target.value); setErro(''); }} placeholder={qtdNum(item.qtd) != null ? paraCampo(qtdNum(item.qtd)!) : 'Quanto'} />
          </label>
          <select value={un} onChange={(e) => setUn(e.target.value)} aria-label="Medida">
            {dados?.unidades.filter((u) => u.codigo !== 'a_gosto').map((u) => <option key={u.codigo} value={u.codigo}>{u.nome}</option>)}
          </select>
          <span className="hint">Na receita: {naReceita}{fator !== 1 && ' (valores para × 1)'}</span>
        </div>
      )}
      <textarea rows={2} maxLength={1000} autoFocus={!item} value={texto} onChange={(e) => { setTexto(e.target.value); setErro(''); }} aria-label="Anotação"
        placeholder={item ? 'Se quiser, por quê: fica mais temperado…' : alvo.tipo === 'passo' ? 'No meu forno levou 25 minutos…' : 'O que lembrar da próxima vez…'} />
      {erro && <p className="est-erro" role="alert">{erro}</p>}
      <div className="nota-botoes">
        <button className="btn primary tiny" disabled={ocupado}>Salvar</button>
        <button type="button" className="btn ghost tiny" onClick={onFechar}>Cancelar</button>
        {nota && <button type="button" className="link-alt" disabled={ocupado} onClick={() => fazer(() => desanotar(nota.id))}>Apagar anotação</button>}
      </div>
    </form>
  );
}

/** Anotações de um trecho que saiu da receita: não somem sem a pessoa saber. */
export function NotasSoltas({ notas }: { notas: Anotacao[] }) {
  const { medidas: M, desanotar } = useApp();
  const [erro, setErro] = useState('');
  if (!notas.length) return null;
  return (
    <div className="notas-soltas nao-imprimir">
      <h3 className="secao">Anotações de trechos que mudaram</h3>
      <ul>
        {notas.map((n) => (
          <li key={n.id}>
            <span>
              <b>{n.ref.replace(/\s*\{[^}]*\}/g, '').slice(0, 90)}</b>:{' '}
              {[n.qtd != null && 'eu uso ' + (M?.qtdLonga({ qtd: n.qtd, unidade: n.unidade, ingrediente: n.ref, obs: '', aGosto: false }, { modo: 'original', fator: 1, alt: {} })?.texto ?? n.qtd), n.texto].filter(Boolean).join(' · ')}
            </span>
            <button type="button" className="link-alt" onClick={() => desanotar(n.id).catch((e) => setErro((e as Error).message))}>Apagar</button>
          </li>
        ))}
      </ul>
      {erro && <p className="est-erro" role="alert">{erro}</p>}
    </div>
  );
}
