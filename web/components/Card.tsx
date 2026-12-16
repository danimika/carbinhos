'use client';
/* Card de receita (na grade e nos carrosséis): todos do mesmo tamanho, com ou sem foto. */
import Link from 'next/link';
import { Icone } from './Icone';
import { useRouter } from 'next/navigation';
import { useApp } from './Provedor';
import Foto from './Foto';
import type { Receita } from '@/lib/tipos';
import { norm } from '@/lib/texto';

export default function Card({ r }: { r: Receita }) {
  const { dados, meus, minhaFavorita, filtros, setFiltros } = useApp();
  const router = useRouter();
  const meta = r.tempo ? r.tempo + ' min' : '';
  return (
    <div className={'card' + (r.favorita ? ' fav' : '')} onClick={() => router.push('/r/' + r.id)}>
      <Foto r={r} vazia />
      {r.rascunho && <span className="selo-rascunho">Rascunho</span>}
      <button
        className={'estrela' + (meus.favoritas.has(r.id) ? ' on' : '')}
        title={meus.favoritas.has(r.id) ? 'Tirar das minhas favoritas' : 'Guardar nas minhas favoritas'}
        aria-pressed={meus.favoritas.has(r.id)}
        onClick={(e) => {
          e.stopPropagation();
          minhaFavorita(r.id);
        }}
      >
        <Icone nome="coracao" cheio={meus.favoritas.has(r.id)} tam={17} />
      </button>
      <h3>
        <Link href={'/r/' + r.id} style={{ color: 'inherit', textDecoration: 'none' }} onClick={(e) => e.stopPropagation()}>
          {r.nome || r.id}
        </Link>
      </h3>
      {/* tempo e tags numa linha só (altura fixa): todos os cards ficam do mesmo tamanho */}
      <div className="card-pe">
        {(dados?.votos[r.id]?.likes ?? 0) > 0 && <span className="meta"><Icone nome="gostei" tam={14} /> {dados!.votos[r.id].likes}</span>}
        {meta && <span className="meta">{meta}</span>}
        {/* tocar na tag filtra por ela (soma aos filtros que já estão ligados) */}
        {r.tags.map((t) => {
          const on = filtros.tags.includes(norm(t));
          return (
            <button
              type="button"
              className={'tag tag-filtro' + (on ? ' on' : '')}
              key={t}
              title={on ? 'Já filtrando por ' + t : 'Filtrar por ' + t}
              onClick={(e) => {
                e.stopPropagation();
                if (!on) setFiltros({ ...filtros, tags: [...filtros.tags, norm(t)] });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              {t}
            </button>
          );
        })}
      </div>
    </div>
  );
}
