import type { Theme } from "~/composables/useThemeStore";

export type ChartTransactionType = "DEPOSIT" | "INVESTMENT" | "EXPENSE";

/** Colors per theme. The colorblind palettes avoid red/green pairs. */
const TYPE_COLORS: Record<Theme, Record<ChartTransactionType, string>> = {
  light: { DEPOSIT: "#2E7D32", INVESTMENT: "#1565C0", EXPENSE: "#C62828" },
  dark: { DEPOSIT: "#66BB6A", INVESTMENT: "#42A5F5", EXPENSE: "#EF5350" },
  deuteranopia: { DEPOSIT: "#0072B2", INVESTMENT: "#F0E442", EXPENSE: "#CC79A7" },
  protanopia: { DEPOSIT: "#0072B2", INVESTMENT: "#F0E442", EXPENSE: "#56B4E9" },
  tritanopia: { DEPOSIT: "#009E73", INVESTMENT: "#E69F00", EXPENSE: "#D55E00" },
  colorblind: { DEPOSIT: "#009E73", INVESTMENT: "#0072B2", EXPENSE: "#D55E00" },
  "high-contrast": { DEPOSIT: "#00FF00", INVESTMENT: "#00FFFF", EXPENSE: "#FF0000" },
};

export function getTypeColors(theme: Theme): Record<ChartTransactionType, string> {
  return TYPE_COLORS[theme] ?? TYPE_COLORS.light;
}
