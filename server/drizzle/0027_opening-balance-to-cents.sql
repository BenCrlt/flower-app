-- Solde d'ouverture au centime : entier -> numeric(12, 2). Le cast d'un entier
-- en numeric est exact, aucune valeur existante n'est perdue.
ALTER TABLE "editions" ALTER COLUMN "openingBalance" SET DATA TYPE numeric(12, 2) USING "openingBalance"::numeric(12, 2);
