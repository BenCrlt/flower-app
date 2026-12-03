import { BudgetLinesItem, LineType, LineTypeEnum } from "@/generated/graphql";
import { formatPriceToEuros } from "@/utils/PriceUtils";

export const getBudgetLineTypeString = (lineType: LineTypeEnum) => {
  switch (lineType) {
    case LineTypeEnum.Income:
      return "recette";
    case LineTypeEnum.Expense:
      return "dépense";
    default:
      return "autre";
  }
};

/**
 * Écart en euros entre le réel et l'estimé. Sans réel (une recette sans
 * vente), il n'y a pas d'écart.
 */
export const getGap = (
  realAmount: number | null,
  estimatedAmount: number,
): number | null => (realAmount === null ? null : realAmount - estimatedAmount);

/**
 * Écart en pourcentage de l'estimé : le seul calcul de l'application.
 * Avec un estimé nul, seul un écart nul a un pourcentage (0 %) ; tout autre
 * écart serait infini, il n'a donc pas de pourcentage.
 */
export const getGapInPercent = (
  realAmount: number | null,
  estimatedAmount: number,
): number | null => {
  const gap = getGap(realAmount, estimatedAmount);
  if (gap === null) {
    return null;
  }
  if (estimatedAmount === 0) {
    return gap === 0 ? 0 : null;
  }
  return (gap / estimatedAmount) * 100;
};

/** L'écart affiché, en pourcentage ou en euros. */
export const getDisplayedGap = (
  realAmount: number | null,
  estimatedAmount: number,
  inPercent: boolean,
): number | null =>
  inPercent
    ? getGapInPercent(realAmount, estimatedAmount)
    : getGap(realAmount, estimatedAmount);

export const formatGapForCell = (gap: number | null, inPercent = false) => {
  if (gap === null) {
    return "-";
  }
  if (!inPercent) {
    return formatSignedEuros(gap);
  }
  return formatGap(gap, inPercent);
};

export const formatGap = (gap: number, inPercent = false, fixedDigits = 2) =>
  `${gap >= 0 ? "+" : ""}${gap.toFixed(fixedDigits)}${inPercent ? "%" : ""}`;

export const formatSignedEuros = (amount: number): string => {
  const sign = amount >= 0 ? "+" : "-";
  return `${sign}${formatPriceToEuros(Math.abs(amount))}`;
};

/**
 * Couleur d'un écart : vert quand il est favorable (plus de recette, moins de
 * dépense), rouge sinon. Un écart nul ou absent reste neutre.
 */
export const getGapColor = (lineType: LineType, gap: number | null): string => {
  if (gap === null || gap === 0) {
    return "text-muted-foreground";
  }
  const isFavorable = lineType === LineType.Income ? gap > 0 : gap < 0;
  return isFavorable ? "text-green-600" : "text-red-600";
};

/** Type de ligne d'une requête (`LineTypeEnum`) vers celui des résultats. */
export const toLineType = (lineType: LineTypeEnum): LineType =>
  lineType === LineTypeEnum.Income ? LineType.Income : LineType.Expense;

export const getRealCostForBudgetLine = (
  line: Pick<BudgetLinesItem, "lineType" | "realCost" | "salesCount">,
): number | null => {
  if (!line.salesCount && line.lineType === LineType.Income) {
    return null;
  }

  return line.realCost ?? null;
};

export const getEstimatedAmount = (row: {
  estimatedUnitPrice: number;
  estimatedQuantity: number;
}) => row.estimatedUnitPrice * row.estimatedQuantity;

export const isUnplannedLine = (row: {
  estimatedUnitPrice: number;
  estimatedQuantity: number;
  realCost: number | null;
}) => getEstimatedAmount(row) === 0 && (row.realCost ?? 0) > 0;
