# CLAUDE.md — flower-app

## Vue d'ensemble

Application de gestion d'événements musicaux (Flower Music Festival) : éditions, budget, caisse enregistreuse, ventes, factures, paiements. Backend GraphQL (Fastify + Mercurius/GQLoom) et frontend React 19 avec TanStack Router.

Monorepo à deux sous-projets indépendants (chacun son `package.json` et son `pnpm-lock.yaml`) :

- `client/` — frontend React. Conventions détaillées : `client/CLAUDE.md`.
- `server/` — backend GraphQL + PostgreSQL. Conventions détaillées : `server/CLAUDE.md`.

## Définition de « terminé »

Une tâche est terminée quand, **dans chaque sous-projet modifié** (`client/` et/ou `server/`) :

```bash
pnpm lint       # 0 erreur (les warnings sont tolérés)
pnpm typecheck  # server/ uniquement : tsc sur src/ et tests/
pnpm build      # compile sans erreur (client : `tsc -b` puis `vite build`)
pnpm test       # suite Vitest (server/ : PostgreSQL requis, voir ci-dessous)
```

Si le schéma GraphQL change : `pnpm generate:schema` (server/) puis `pnpm codegen` (client/), et commiter `server/generated/` et `client/src/generated/`.

Tests serveur : base `postgresql://admin:admin@localhost:5432/flower-app-test` (Postgres du docker compose), créée si absente et migrée au démarrage. Autre serveur, port ou nom de base : `TEST_DATABASE_URL=postgresql://admin:admin@localhost:<port>/flower-app-test-<suffixe> pnpm test` (le nom doit contenir « test »). Voir `server/tests/README.md`.

Ce sont exactement les checks de la CI (`.github/workflows/ci.yml`) : une erreur locale = une PR rouge. Corriger la cause dans le code ; un `eslint-disable` n'est acceptable qu'avec un commentaire qui justifie l'exception.

## CI (GitHub Actions)

- `.github/workflows/ci.yml` : jobs déclenchés uniquement si `client/**` ou `server/**` change (filtre `dorny/paths-filter`) :
  - client : `client-lint`, `client-build` (typage + build), `client-test` ;
  - server : `server-lint`, `server-typecheck` (src/ + tests/), `server-build`, `server-test` (service Postgres 15, `TEST_DATABASE_URL` vers `flower-app-test`) ;
  - `generated` : régénère schéma GraphQL et types client, échoue si le résultat diffère de ce qui est commité.
- `.github/actions/setup/` : action composite partagée (pnpm + Node 24 + cache + install).
- `CI OK` est le seul check requis sur `master` : tout nouveau job doit être ajouté à ses `needs`.
- `build-push-client.yml` / `build-push-server.yml` : build et push des images Docker sur GHCR (déclenchement manuel).

## Style de code

- Guillemets doubles, points-virgules, trailing commas
- Largeur de ligne : 80 caractères, indentation : 2 espaces
- ESLint : `@eslint/js` recommended + `typescript-eslint/recommended`
- Prettier pour le formatage (`pnpm format` dans le sous-projet)

## Workflow Git

- Branche principale : `master`
- Branches de développement : `claude/<nom>` (ex: `claude/crazy-joliot`)

## Agent skills

### Issue tracker

Les issues et specs vivent dans les GitHub Issues de `BenCrlt/flower-app` (CLI `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Labels par défaut : `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context : `GLOSSARY.md` + `docs/adr/` à la racine. See `docs/agents/domain.md`.
