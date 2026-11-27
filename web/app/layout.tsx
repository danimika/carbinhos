import type { Metadata, Viewport } from 'next';
import { Fraunces, Outfit } from 'next/font/google';
import Provedor from '@/components/Provedor';
import './globals.css';

const fraunces = Fraunces({ variable: '--font-fraunces', subsets: ['latin'], style: ['normal', 'italic'], axes: ['opsz'] });
const outfit = Outfit({ variable: '--font-outfit', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Carbinhos',
  description: 'Caderninho de receitas',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR" className={`${fraunces.variable} ${outfit.variable}`}>
      <body>
        <Provedor>{children}</Provedor>
      </body>
    </html>
  );
}
