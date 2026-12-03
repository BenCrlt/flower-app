import { LineType } from "@/generated/graphql";
import { formatGapForCell, getDisplayedGap, getGapColor } from "../utils";

interface Props {
  lineType: LineType;
  realAmount: number | null;
  estimatedAmount: number;
  inPercent: boolean;
}

export function BudgetGapCell({
  lineType,
  realAmount,
  estimatedAmount,
  inPercent,
}: Props) {
  const gap = getDisplayedGap(realAmount, estimatedAmount, inPercent);

  return (
    <div className={`text-right font-medium ${getGapColor(lineType, gap)}`}>
      {formatGapForCell(gap, inPercent)}
    </div>
  );
}
