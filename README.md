# carbinhos

Caderninho de receitas: qualquer pessoa vê as receitas; só a dona entra (e-mail e senha) e edita.

No ar em **https://carbinhos.vercel.app** — a Vercel publica sozinha a cada push na `main`
(root directory `web`; variáveis `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
Mudança no banco: aplicar a migração no Supabase junto com o push que depende dela.

- `web/` — app em Next.js (React). Lê o Supabase direto do navegador.
- `supabase/` — banco: `migrations/0001_carbinhos.sql` (tabelas, regras de acesso, funções) e
  `dados_iniciais.sql` (o que veio da planilha antiga).
- `apps-script/` — versão antiga (Google Apps Script + planilha), mantida só como referência.

## Rodar no computador

```bash
cd web
cp .env.example .env.local   # e preencha com a URL e a chave publicável do projeto no Supabase
npm install
npm run dev                  # http://localhost:3000
npm test                     # testes das medidas e do leitor de receita colada
```

## Quem pode editar

No Supabase, em Authentication: o cadastro novo fica desligado e só a dona existe em Users
(criada com e-mail e senha). Para alguém editar, o id do usuário precisa estar na tabela `donos`:

```sql
insert into public.donos (user_id) select id from auth.users where email = '...';
```

Leitura é pública; todas as alterações passam pelas regras (RLS) do banco.
