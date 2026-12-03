-- Prix de vente figé : les ventes sans prix reçoivent le prix estimé actuel de
-- leur ligne budgétaire (le réel affiché ne change donc pas), puis le prix de
-- vente devient obligatoire.
UPDATE "sales" SET "unitPrice" = "budget_lines"."estimatedUnitPrice" FROM "budget_lines" WHERE "sales"."budgetLineId" = "budget_lines"."id" AND "sales"."unitPrice" IS NULL;--> statement-breakpoint
ALTER TABLE "sales" ALTER COLUMN "unitPrice" SET NOT NULL;
