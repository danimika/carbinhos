/* Foto da receita: o "Link da foto" se tiver; senão o post do Instagram recortado (embed oficial). */
import type { Receita } from '@/lib/tipos';
import { Icone } from './Icone';

export function fotoUrl(u: string): string {
  u = (u || '').trim();
  if (!u) return '';
  const m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]+)/);
  return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w800` : u;
}

export function instaEmbed(u: string): string {
  const m = (u || '').match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/);
  if (!m) return '';
  return `https://www.instagram.com/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}/embed/`;
}

export default function Foto({ r, classe = '', vazia = false }: { r: Receita; classe?: string; vazia?: boolean }) {
  const f = fotoUrl(r.foto);
  if (f) return <div className={'foto ' + classe} style={{ backgroundImage: `url("${f}")` }} />;
  const e = instaEmbed(r.insta);
  if (e)
    return (
      <div className={'foto ig ' + classe}>
        <iframe src={e} loading="lazy" scrolling="no" tabIndex={-1} aria-hidden="true" title="" />
      </div>
    );
  // nos cards, sem imagem: um espaço do mesmo tamanho, para todos os cards ficarem iguais
  return vazia ? <div className={'foto sem ' + classe} aria-hidden="true"><Icone nome="prato" tam={40} /></div> : null;
}
