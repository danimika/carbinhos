'use client';
/* Na receita: uma bolinha em cada ingrediente (passando o mouse ou tocando, quanto tem em casa) e uma linha no topo com o que falta. */
import { useState } from 'react';
import { Icone } from './Icone';
import { useApp } from './Provedor';
import { textoCasa, type Casa, type Fora, type NaCozinha } from '@/lib/casa';
import { chaveIng } from '@/lib/medidas';

const CHAVE = 'carb_em_casa';

/** Mostrar ou não (fica lembrado no aparelho). */
export function useMostrarCasa(): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(() => {
    try { return localStorage.getItem(CHAVE) !== 'nao'; } catch { return true; }
  });
  return [v, (x) => {
    setV(x);
    try { localStorage.setItem(CHAVE, x ? 'sim' : 'nao'); } catch {}
  }];
}

export function NotaCasa({ c, nome, doce }: { c?: Casa; nome: string; doce: boolean }) {
  const { abrirConversoes } = useApp();
  const [aberta, setAberta] = useState(false);
  if (!c) return null;
  const [forte, resto] = textoCasa(c, doce);
  const outroNome = chaveIng(c.item.ingrediente) !== chaveIng(nome);
  const curto = (outroNome ? c.item.ingrediente + ': ' : '') + forte + (resto ? ', ' + resto : '');
  return (
    <>
      <button type="button" className={'casa-bola ' + c.situacao} aria-expanded={aberta} aria-label={'Em casa: ' + curto} onClick={() => setAberta(!aberta)}><i aria-hidden="true" /></button>
      {/* com o mouse flutua embaixo da linha; tocando, abre no lugar */}
      <span className={'casa-det' + (aberta ? ' aberta' : '')}>
        {outroNome && c.item.ingrediente + ': '}
        <b>{outroNome ? forte[0].toLowerCase() + forte.slice(1) : forte}</b>
        {resto && ' · ' + resto}
        {c.semPeso && <>{' · '}<button type="button" onClick={() => abrirConversoes(c.item.ingrediente)}>falta o peso para comparar</button></>}
      </span>
    </>
  );
}

const nomes = (l: Fora[]) => l.map((x) => x.nome + (x.opcional ? ' (opcional)' : '') + (x.tem ? ` (tem ${x.tem})` : '')).join(', ');

export function ResumoCasa({ casa, doce, mostrar, setMostrar }: { casa: NaCozinha; doce: boolean; mostrar: boolean; setMostrar: (v: boolean) => void }) {
  const [aberto, setAberto] = useState(false);
  if (!mostrar) return <button type="button" className="casa-linha" onClick={() => setMostrar(true)}><Icone nome="geladeira" tam={16} /> Ver o que tenho em casa</button>;
  const cs = [...casa.por.values()];
  const dos = (...s: Casa['situacao'][]): Fora[] => cs.filter((c) => s.includes(c.situacao)).map((c) => ({ nome: c.pedido, opcional: c.opcional, tem: c.outro?.ingrediente }));
  const falta = dos('falta', 'acabou');
  const acabando = dos('acabando');
  const confira = cs.filter((c) => c.semPeso).map((c) => ({ nome: c.pedido, opcional: c.opcional }));
  // na linha, só a conta do que a receita precisa mesmo
  const n = [...falta, ...casa.fora].filter((x) => !x.opcional).length;
  return (
    <div className="casa-resumo">
      <button type="button" className="casa-linha" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        <Icone nome="geladeira" tam={16} /> {n ? `Em casa: ${n === 1 ? 'falta 1 ingrediente' : `faltam ${n} ingredientes`}` : confira.length ? 'Em casa: confira se dá' : 'Tem tudo em casa'}
        <Icone nome="chevron" tam={14} />
      </button>
      {aberto && (
        <div className="casa-quadro">
          {falta.length > 0 && <p><b>Não chega:</b> {nomes(falta)}</p>}
          {casa.fora.length > 0 && <p><b>Não está no estoque:</b> {nomes(casa.fora)}</p>}
          {confira.length > 0 && <p><b>Confira se dá:</b> {nomes(confira)}</p>}
          {acabando.length > 0 && <p><b>Acabando:</b> {nomes(acabando)}</p>}
          <p className="casa-legenda">
            <span><i className="casa-ponto sobra" /> {doce ? 'tem de sobra' : 'pode abusar'}</span>
            <span><i className="casa-ponto justo" /> dá, sem exagerar</span>
            <span><i className="casa-ponto falta" /> não chega</span>
          </p>
          <button type="button" className="casa-esconder" onClick={() => setMostrar(false)}>Esconder as bolinhas</button>
        </div>
      )}
    </div>
  );
}
