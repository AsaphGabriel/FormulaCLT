# Fórmula CLT — Campeonato de Kart (Temporada 2027)

Sistema web responsivo para acompanhamento da **Fórmula CLT (Temporada 2027 — 12 etapas, 13 pilotos oficiais iniciais)** com extração de resultados **exclusivamente via PDF do sistema LapTime**, banco **SQLite WASM local-only** (`sql.js` + `IndexedDB`) pronto para migração a **Supabase/Turso**, controle de cargos (**Organizador** / **Membro**) e deploy automático via **GitHub Pages**.

## Funcionalidades (Fase 1)
- **Classificação & Calendário (Jan–Dez 2027):** visualização responsiva (mobile e desktop) com cores de piloto inspiradas no cartaz oficial. Pontuação automática fica desativada (`0`) até definição das regras, mas todas as métricas do PDF já ficam salvas para recálculo retroativo na Fase 2 (`ScoringEngine` plugável).
- **Extração Exclusiva via PDF (LapTime):** parser geométrico em `pdfjs-dist` rodando 100% no navegador, com deduplicação por hash SHA-256.
- **Conferência de Vínculos e Aliases:** resolve automaticamente nomes completos e truncados (`...`), bloqueia ambiguidades (ex.: dois Farids) para escolha manual do Organizador, classifica competidores externos como avulsos e memoriza apelidos (`driver_aliases`).
- **SQL Local-Only + Portabilidade:** SQLite real em WebAssembly persistido em IndexedDB, com migrations versionadas (`up`/`down`) e Exportar/Importar `.sqlite` e `.json`.
- **Grupo, Cargos e Convites:** schema completo de membros/convites (`?invite=<token>`) e destravamento do modo Organizador via PIN validado por hash SHA-256.

## Desenvolvimento Local

```bash
npm install
npm run dev
```

## Validação e Build

```bash
npx tsc --noEmit
npx vitest run
npm run build
```

## Deploy Automático (GitHub Pages) & Colaboração
- **Push em `main`:** `.github/workflows/deploy.yml` executa `tsc --noEmit`, `vitest run` e `npm run build` e publica `./dist` automaticamente no GitHub Pages.
- **Colaboração via PR com Auto-Merge Seguro:** colaboradores autorizados criam uma branch no repositório (ex.: `git checkout -b feat/minha-melhoria`) e abrem PR para `main`. O workflow `.github/workflows/auto-merge-pr.yml` valida typecheck, testes, build, varredura anti-XSS/segredos e Path Guard (travando mudanças em `.github/`, `supabase/`, `package.json`, `vite.config.ts` e `src/domain/security.ts` para revisão manual); passando nas 4 travas, faz merge automático e publica no GitHub Pages.
