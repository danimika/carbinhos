'use client';
/* Comentários de uma receita: todos leem; quem entrou comenta; cada um apaga os seus e a dona apaga qualquer um. */
import { useCallback, useEffect, useState } from 'react';
import { useApp } from './Provedor';
import Lixeira from './Lixeira';
import { apagarComentario, carregarComentarios, comentar } from '@/lib/dados';
import type { Comentario } from '@/lib/tipos';

const quando = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Comentarios({ receita }: { receita: string }) {
  const { logada, dona, perfil, abrirLogin } = useApp();
  const [lista, setLista] = useState<Comentario[] | null>(null);
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = useCallback(() => carregarComentarios(receita).then(setLista).catch((e) => setErro((e as Error).message)), [receita]);
  useEffect(() => {
    carregar();
  }, [carregar]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    setOcupado(true);
    setErro('');
    try {
      await comentar(receita, texto);
      setTexto('');
      await carregar();
    } catch (er) {
      setErro((er as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function apagar(id: number) {
    setErro('');
    try {
      await apagarComentario(id);
      await carregar();
    } catch (er) {
      setErro((er as Error).message);
    }
  }

  return (
    <section className="comentarios">
      <h3 className="secao">Comentários {lista && lista.length > 0 && <span className="conta">{lista.length}</span>}</h3>
      {lista === null && !erro && <p className="hint">Carregando…</p>}
      {lista?.length === 0 && <p className="hint">Ninguém comentou ainda.</p>}
      <ul className="lista-com">
        {lista?.map((c) => (
          <li key={c.id}>
            <span className="eu">
              {c.foto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.foto} alt="" referrerPolicy="no-referrer" />
              ) : (
                <span className="eu-letra">{(c.dona ? 'D' : c.nome).charAt(0).toUpperCase()}</span>
              )}
            </span>
            <div className="com-corpo">
              <div className="com-quem">
                <b>{c.dona && c.nome === 'Visitante' ? 'Dona do caderno' : c.nome}</b>
                {c.dona && <span className="selo">dona</span>}
                <span className="com-data">{quando(c.criado_em)}</span>
              </div>
              <p>{c.texto}</p>
            </div>
            {(dona || c.user_id === perfil?.id) && (
              <Lixeira rotulo="Apagar comentário" titulo="Apagar este comentário?" mensagem={c.texto.length > 120 ? c.texto.slice(0, 120) + '…' : c.texto} onApagar={() => apagar(c.id)} />
            )}
          </li>
        ))}
      </ul>
      {logada ? (
        <form className="com-form" onSubmit={enviar}>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Fez a receita? Conte como ficou, dicas, trocas…" maxLength={2000} rows={3} />
          <div className="com-acoes">
            {erro && <span className="erro">{erro}</span>}
            <button className="btn primary tiny" disabled={ocupado || !texto.trim()}>{ocupado ? 'Publicando…' : 'Comentar'}</button>
          </div>
        </form>
      ) : (
        <button type="button" className="btn ghost tiny" onClick={abrirLogin}>Entre para comentar</button>
      )}
      {!logada && erro && <p className="erro">{erro}</p>}
    </section>
  );
}
