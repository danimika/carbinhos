'use client';
/* Histórico de quem está logado: o que fez em cada dia, e as receitas que mais fez. Só a própria pessoa vê. */
import { Icone } from '@/components/Icone';
import Link from 'next/link';
import { useApp } from '@/components/Provedor';
import Lixeira from '@/components/Lixeira';
import { fmt } from '@/lib/medidas';
import { nomeDia } from '@/lib/compras';

export default function Historico() {
  const { dados, logada, feitos, apagarFeito, abrirLogin, estoque } = useApp();
  if (!dados) return <p className="carregando">Carregando…</p>;

  const nome = (id: string) => dados.receitas.find((r) => r.id === id)?.nome ?? id;
  const topo = (
    <div className="det-top">
      <Link className="voltar" href="/"><Icone nome="voltar" /> Receitas</Link>
      <Link className="btn ghost tiny" href="/planejar">Planejamento</Link>
    </div>
  );

  if (!logada)
    return (
      <div className="historico">
        {topo}
        <p className="vazio">
          O histórico é guardado na sua conta. <button className="btn primary tiny" onClick={abrirLogin}>Entrar com o Google</button>
        </p>
      </div>
    );

  // por dia (já vem do mais recente)
  const dias: { dia: string; itens: typeof feitos }[] = [];
  for (const f of feitos) {
    const ult = dias[dias.length - 1];
    if (ult?.dia === f.dia) ult.itens.push(f);
    else dias.push({ dia: f.dia, itens: [f] });
  }
  // mais feitas
  const conta = new Map<string, { vezes: number; ultima: string }>();
  for (const f of feitos) {
    const c = conta.get(f.receita);
    conta.set(f.receita, { vezes: (c?.vezes ?? 0) + 1, ultima: c?.ultima ?? f.dia });
  }
  const mais = [...conta.entries()].sort((a, b) => b[1].vezes - a[1].vezes || b[1].ultima.localeCompare(a[1].ultima)).slice(0, 10);
  const ano = (d: string) => d.slice(0, 4);
  const anoAtual = new Date().getFullYear().toString();

  return (
    <div className="historico">
      {topo}
      <p className="eyebrow">Só você vê</p>
      <h2>O que eu fiz</h2>

      {feitos.length === 0 ? (
        <p className="vazio">Nada ainda. Na receita ou no planejamento, toque em “Fiz”.</p>
      ) : (
        <>
          <h3 className="secao">Mais feitas</h3>
          <ol className="ranking">
            {mais.map(([id, c]) => (
              <li key={id}>
                <Link href={'/r/' + id}>{nome(id)}</Link>
                <span className="meta">
                  {c.vezes === 1 ? '1 vez' : c.vezes + ' vezes'} · última em {nomeDia(c.ultima)}
                  {ano(c.ultima) !== anoAtual ? ' ' + ano(c.ultima) : ''}
                </span>
              </li>
            ))}
          </ol>

          <h3 className="secao">Dia a dia</h3>
          <div className="dias">
            {dias.map(({ dia, itens }) => (
              <section key={dia} className="dia">
                <h4>
                  {nomeDia(dia)}
                  {ano(dia) !== anoAtual ? ' ' + ano(dia) : ''}
                </h4>
                <ul>
                  {itens.map((f) => (
                    <li key={f.id} className="prato">
                      <Link href={'/r/' + f.receita + (f.fator !== 1 ? '?x=' + f.fator : '')} className="prato-nome">{nome(f.receita)}</Link>
                      {f.fator !== 1 && <span className="meta"> × {fmt(f.fator)}</span>}
                      <Lixeira rotulo="Tirar do histórico" titulo="Tirar do histórico?" mensagem={`${nome(f.receita)} em ${nomeDia(f.dia)}.${estoque.length ? ' O que saiu do estoque por causa dele volta.' : ''}`} onApagar={() => apagarFeito(f.id)} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
