# Flower Music Festival

Gestion financière d'un festival de musique associatif : budget de chaque édition, encaissements sur place et en ligne, factures fournisseurs, passage d'une édition à la suivante.

## Édition et clôture

**Édition**:
Une occurrence du festival, avec ses dates, son budget et ses encaissements. Une seule édition est active à la fois.
_Avoid_: Événement, festival, année

**Solde d'ouverture**:
Montant en caisse au début d'une édition, au centime près, hérité du solde de clôture de l'édition précédente.
_Avoid_: Report, solde initial

**Clôture**:
Passage d'une édition active à l'édition suivante : l'édition clôturée devient inactive et son solde de clôture devient le solde d'ouverture de la nouvelle.
_Avoid_: Archivage, fermeture

**Solde de clôture**:
Solde d'ouverture + réel des recettes + écart de clôture − réel des dépenses, au centime près.

**Écart de clôture**:
Montant constaté à la clôture entre le solde réellement compté et le solde calculé, enregistré comme une recette (positive ou négative).
_Avoid_: Ajustement, régularisation

## Budget

**Ligne budgétaire**:
Un poste du budget d'une édition, de type recette ou dépense, avec une quantité estimée et un prix estimé.
_Avoid_: Produit, article (sauf côté caisse)

**Prix estimé**:
Prix unitaire prévu au budget pour une ligne budgétaire. Il sert à construire le budget estimé et ne détermine jamais le montant d'une vente déjà faite.
_Avoid_: Prix catalogue, prix de vente

**Estimé**:
Montant attendu d'une ligne budgétaire (quantité estimée × prix estimé), ou la somme de ces montants.
_Avoid_: Prévisionnel, budget prévu

**Réel**:
Montant effectivement constaté : somme des ventes non annulées pour une recette, somme des paiements des factures payées pour une dépense.
_Avoid_: Coût réel (pour une recette), réalisé

**Écart**:
Différence entre le réel et l'estimé d'une ligne budgétaire ou d'un total.
_Avoid_: Delta, gap

**Ligne imprévue**:
Ligne budgétaire dont l'estimé est nul mais qui a un réel positif.
_Avoid_: Hors budget

## Encaissement

**Commande**:
Un encaissement unique (un passage en caisse ou une commande HelloAsso), qui regroupe une ou plusieurs ventes. Une commande sans vente n'existe pas.
_Avoid_: Transaction, panier, ticket

**Vente**:
Une ligne d'une commande : une ligne budgétaire de type recette, une quantité et un prix de vente.
_Avoid_: Article vendu, item

**Prix de vente**:
Prix unitaire réellement encaissé pour une vente, figé au moment de la vente (montant payé sur HelloAsso, montant saisi pour un prix libre, prix affiché en caisse sinon).
_Avoid_: Prix estimé, prix catalogue

**Prix libre**:
Ligne budgétaire de recette dont le prix de vente est saisi au moment de la vente (don, participation libre), toujours en quantité 1.
_Avoid_: Don (sauf pour désigner le cas d'usage)

**Vente annulée**:
Vente qui reste enregistrée mais ne compte plus dans le réel. Une annulation est définitive et impossible sur une édition clôturée. Une vente de caisse n'est annulée à la main que par un administrateur ; une vente HelloAsso n'est annulée que par un remboursement ou une annulation côté HelloAsso.
_Avoid_: Vente supprimée, remboursement

**Annuler une commande**:
Annuler toutes les ventes d'une commande.

**Origine**:
Canal par lequel une commande arrive (une caisse physique, HelloAsso…), qui détermine les lignes budgétaires vendables.
_Avoid_: Source, canal de vente, point de vente

## HelloAsso

**Synchronisation HelloAsso**:
Import des commandes HelloAsso d'une période dans une édition. On peut la relancer autant de fois qu'on veut : relancer sur une période déjà importée ne crée jamais de doublon.
_Avoid_: Import, synchro (à l'écrit)

**Doublon HelloAsso**:
Deux commandes ou deux ventes qui correspondent à la même commande ou au même article HelloAsso. Interdit.

## Dépenses

**Facture**:
Demande de paiement d'un fournisseur pour une édition. Seules les factures payées comptent dans le réel des dépenses.
_Avoid_: Note, devis

**Paiement**:
Une ligne d'une facture (quantité × prix unitaire).
_Avoid_: Règlement, versement
