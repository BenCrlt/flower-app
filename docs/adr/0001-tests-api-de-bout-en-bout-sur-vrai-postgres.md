# Tests de l'API de bout en bout sur un vrai PostgreSQL

Les tests anti-régression du serveur appellent la route GraphQL (`buildApp()` + `app.inject`) avec une vraie session Better Auth. Ils traversent les resolvers, les `utils/` et Drizzle, jusqu'à une vraie base PostgreSQL : la base `flower-app-test` du `docker-compose.yml` en local, un service `postgres` en CI. Ni Drizzle ni la base ne sont simulés. Les règles qu'on veut protéger (montants, doublons HelloAsso, clôture) reposent sur du SQL : contraintes uniques, `onConflictDoNothing`, cascades, agrégats, transactions. Une base simulée laisserait passer exactement ces régressions. Seules les API externes (HelloAsso, Google Drive, SumUp) sont simulées, avec MSW.

## Consequences

- La base est vidée (`TRUNCATE … RESTART IDENTITY CASCADE`) avant chaque test, et non nettoyée après, pour qu'un test qui plante ne pollue pas le suivant.
- Les fichiers de test s'exécutent les uns après les autres sur une seule base. Si un jour la suite devient trop lente, on passera à une base par worker plutôt qu'à une base simulée.
- `db` étant créée à l'import à partir de `DATABASE_URL`, cette variable doit être fixée avant le chargement du moindre module applicatif.
