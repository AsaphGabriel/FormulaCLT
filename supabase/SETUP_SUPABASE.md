# Como ativar o Banco Gratuito na Nuvem (Supabase + GitHub Pages)

O site funciona automaticamente em **SQLite Local** se nenhuma chave do Supabase estiver configurada, e entra automaticamente em **Modo Nuvem Sincronizada (PostgreSQL + RLS)** assim que você configurar os 2 segredos abaixo.

## Passo 1 — Criar o projeto gratuito no Supabase
1. Acesse https://supabase.com e crie um projeto gratuito (Free Tier — 500 MB).
2. No menu lateral, abra **SQL Editor** -> **New query**.
3. Cole o conteúdo de `supabase/001_formulaclt_cloud.sql` e clique em **Run**.
4. Em seguida, rode este comando no SQL Editor (substituindo pela sua senha):
   ```sql
   INSERT INTO public.managers (id, username, password_hash, is_master, active)
   VALUES ('mgr_master', 'asaph', crypt('SUA_SENHA_FORTE_AQUI', gen_salt('bf')), true, true)
   ON CONFLICT (username) DO NOTHING;
   ```

## Passo 2 — Ligar no GitHub Pages (automático)
1. No Supabase, vá em **Project Settings -> API** e copie:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon / public key** (segura para ir no frontend porque o RLS bloqueia toda escrita direta!)
2. No repositório `AsaphGabriel/FormulaCLT` no GitHub, vá em **Settings -> Secrets and variables -> Actions -> Variables (ou Secrets)** e adicione:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Rode o workflow **CI & Deploy to GitHub Pages** (ou faça um push em `main`).

Pronto! Todo mundo acessa os mesmos resultados em tempo real pelo código do campeonato (`FCLT27`), sem precisar de conta, e só os gerenciadores criados por você (usuário + senha, sem e-mail) conseguem editar!
