# Tests serveur

Tests de bout en bout de l'API GraphQL contre un vrai PostgreSQL (voir
`docs/adr/0001-tests-api-de-bout-en-bout-sur-vrai-postgres.md`).

```bash
docker compose up -d db   # depuis server/
pnpm test                 # ou pnpm test:watch
```

## Base de test

- Par défaut : `postgresql://admin:admin@localhost:5432/flower-app-test`.
- Surchargeable avec `TEST_DATABASE_URL` (le nom de la base doit contenir
  « test ») :

  ```bash
  TEST_DATABASE_URL=postgresql://admin:admin@localhost:5432/flower-app-test-68 pnpm test
  ```

- La base est créée si elle n'existe pas, puis les migrations Drizzle sont
  appliquées une fois au démarrage. Elle est vidée avant chaque test et les
  fichiers de test s'exécutent l'un après l'autre.
- `DATABASE_URL` est forcée vers la base de test dans `vitest.config.ts` : la
  base de dev n'est jamais utilisée.

## Organisation

- `tests/<module>/` : tests rangés par métier, mêmes noms que `src/modules/`.
- `tests/utils/` : application en mémoire et `sendGraphQL` (`app.ts`),
  connexion Better Auth (`auth.ts`), factories (`factories.ts`), base
  (`database.ts`), simulation HTTP MSW (`msw.ts`), documents GraphQL
  partagés entre fichiers avec leurs raccourcis (`documents.ts` :
  `validateOrder`, `closeEdition`, `getOrders`, `getEditions`).
- Aucun test n'atteint une API externe : toute requête vers un hôte non local
  sans handler MSW échoue. Ajouter les réponses simulées avec
  `mswServer.use(...)` dans le test.
- `tests/helloasso/` : édition reliée à HelloAsso et ses raccourcis
  (`festival.ts` : `setUpFestival`, `synchronize`…), faux HelloAsso
  (`fake-helloasso.ts` : jeton OAuth et
  commandes paginées) et réponses enregistrées de l'API v5 (`fixtures/`, avec
  les valeurs d'état vérifiées et les points encore à confirmer).
