'use client';
/* Painel da dona: só totais (quantas pessoas, pratos mais feitos, mais favoritados). Ninguém aparece por nome. */
import { Icone } from '@/components/Icone';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/components/Provedor';
import { metricasDona, type Metricas } from '@/lib/dados';
import { nomeDia } from '@/lib/compras';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export default function Painel() {
  const { dados, dona } = useApp();
  const [m, setM] = useState<Metricas | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!dona) return;
    metricasDona().then(setM).catch((e) => setErro((e as Error).message));
  }, [dona]);

  if (!dados) return <p className="carregando">Carregando…</p>;
  if (!dona)
    return (
      <div className="vazio">
        Só a dona do caderno vê o painel. <Link href="/">Voltar</Link>
      </div>
    );

  const nome = (id: string) => dados.receitas.find((r) => r.id === id)?.nome ?? id;
  const votos = Object.entries(dados.votos)
    .filter(([, v]) => v.likes + v.dislikes > 0)
    .sort((a, b) => b[1].likes - a[1].likes || a[1].dislikes - b[1].dislikes)
    .slice(0, 10);
  const maxMes = Math.max(1, ...(m?.feitos_mes ?? []).map((x) => x.vezes));

  return (
    <div className="painel">
      <div className="det-top">
        <Link className="voltar" href="/"><Icone nome="voltar" /> Receitas</Link>
      </div>
      <p className="eyebrow">Só você vê · só totais, ninguém por nome</p>
      <h2>Painel</h2>
      {erro && <p className="erro">{erro}</p>}
      {!m && !erro && <p className="carregando">Carregando…</p>}
      {m && (
        <>
          <div className="numeros">
            <div><b>{m.usuarios}</b><span>contas</span></div>
            <div><b>{m.novos_30d}</b><span>novas em 30 dias</span></div>
            <div><b>{m.ativos_30d}</b><span>entraram em 30 dias</span></div>
            <div><b>{m.planejando}</b><span>com algo planejado</span></div>
            <div><b>{m.com_historico}</b><span>marcaram pratos feitos</span></div>
            <div><b>{m.comentarios_30d}</b><span>comentários em 30 dias</span></div>
          </div>

          <h3 className="secao">Pratos mais feitos (todo mundo)</h3>
          {m.feitos.length ? (
            <ol className="ranking">
              {m.feitos.map((f) => (
                <li key={f.receita_id}>
                  <Link href={'/r/' + f.receita_id}>{nome(f.receita_id)}</Link>
                  <span className="meta">
                    {f.vezes === 1 ? '1 vez' : f.vezes + ' vezes'} · {f.pessoas === 1 ? '1 pessoa' : f.pessoas + ' pessoas'} · última em {nomeDia(f.ultima)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="hint">Ninguém marcou pratos feitos ainda.</p>
          )}

          {m.feitos_mes.length > 0 && (
            <>
              <h3 className="secao">Pratos feitos por mês</h3>
              <div className="barras-mes">
                {m.feitos_mes.map((x) => (
                  <div key={x.mes} title={`${x.vezes} pratos`}>
                    <span className="n">{x.vezes}</span>
                    <span className="b" style={{ height: `${(x.vezes / maxMes) * 100}%` }} />
                    <span className="m">{MESES[+x.mes.slice(5) - 1]}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          <h3 className="secao">Mais favoritadas</h3>
          {m.favoritas.length ? (
            <ol className="ranking">
              {m.favoritas.map((f) => (
                <li key={f.receita_id}>
                  <Link href={'/r/' + f.receita_id}>{nome(f.receita_id)}</Link>
                  <span className="meta">{f.pessoas === 1 ? '1 pessoa' : f.pessoas + ' pessoas'}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="hint">Nenhuma favorita ainda.</p>
          )}

          <h3 className="secao">Mais votadas</h3>
          {votos.length ? (
            <ol className="ranking">
              {votos.map(([id, v]) => (
                <li key={id}>
                  <Link href={'/r/' + id}>{nome(id)}</Link>
                  <span className="meta"><Icone nome="gostei" tam={14} /> {v.likes} · <Icone nome="naoGostei" tam={14} /> {v.dislikes}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="hint">Nenhum voto ainda.</p>
          )}
          <p className="hint">Visitas por página (quais receitas mais abrem) ainda não são contadas.</p>
        </>
      )}
    </div>
  );
}
