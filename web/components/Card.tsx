'use client';
/* Card de receita (na grade e nos carrosséis): todos do mesmo tamanho, com ou sem foto. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from './Provedor';
import Foto from './Foto';
import type { Receita } from '@/lib/tipos';

export default function Card({ r }: { r: Receita }) {
  const { dona, favoritar } = useApp();
  const router = useRouter();
  const meta = r.tempo ? r.tempo + ' min' : '';
  return (
    <div className={'card' + (r.favorita ? ' fav' : '')} onClick={() => router.push('/r/' + r.id)}>
      <Foto r={r} vazia />
      {(dona || r.favorita) && (
        <button
          className={'estrela' + (r.favorita ? ' on' : '')}
          title={r.favorita ? 'Tirar das favoritas' : 'Favoritar'}
          disabled={!dona}
          onClick={(e) => {
            e.stopPropagation();
            favoritar(r.id);
          }}
        >
          {r.favorita ? '★' : '☆'}
        </button>
      )}
      <h3>
        <Link href={'/r/' + r.id} style={{ color: 'inherit', textDecoration: 'none' }} onClick={(e) => e.stopPropagation()}>
          {r.nome || r.id}
        </Link>
      </h3>
      {/* tempo e tags numa linha só (altura fixa): todos os cards ficam do mesmo tamanho */}
      <div className="card-pe">
        {meta && <span className="meta">{meta}</span>}
        {r.tags.map((t) => (
          <span className="tag" key={t}>{t}</span>
        ))}
      </div>
    </div>
  );
}
