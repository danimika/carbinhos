import type { NextConfig } from 'next';

// O app lê o Supabase direto do navegador (leitura pública, regras no banco), então não
// usa o cacheComponents/partialPrefetching que o create-next-app liga por padrão.
const nextConfig: NextConfig = {};

export default nextConfig;
