import { TransactionType } from "~/constants/transactions.js";

export type TrendGranularity = "day" | "week" | "month";

export interface TrendPoint {
  /** Stable key, e.g. "2026-08-05" or "2026-08". */
  key: string;
  /** Short axis label. */
  label: string;
  /** Long label for tables and screen readers. */
  description: string;
  expenses: number;
  income: number;
}

interface TrendTransaction {
  date: Date | string | number;
  amount: number;
  type: string;
}

export interface PeriodSummary {
  deposits: number;
  expenses: number;
  investments: number;
  balance: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const daysBetween = (start: Date, end: Date) =>
  Math.round((startOfDay(end).getTime() - startOfDay(start).getTime()) / DAY_MS);

const pad = (value: number) => String(value).padStart(2, "0");
const dayKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const monthKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;

const shortDate = (date: Date) => `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
const longDate = (date: Date) =>
  date.toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });
const monthLabel = (date: Date) =>
  date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");

export function chooseGranularity(start: Date, end: Date): TrendGranularity {
  const days = daysBetween(start, end) + 1;
  if (days <= 45) return "day";
  if (days <= 180) return "week";
  return "month";
}

/** Groups transactions of [start, end] into day, week or month buckets for the trend chart. */
export function buildSpendingTrend(
  transactions: TrendTransaction[],
  start: Date,
  end: Date
): { granularity: TrendGranularity; points: TrendPoint[] } {
  const granularity = chooseGranularity(start, end);
  const first = startOfDay(start);
  const last = startOfDay(end);
  const points = new Map<string, TrendPoint>();

  const bucketFor = (date: Date): { key: string; label: string; description: string } => {
    if (granularity === "day") {
      return { key: dayKey(date), label: pad(date.getDate()), description: longDate(date) };
    }
    if (granularity === "month") {
      return {
        key: monthKey(date),
        label: monthLabel(date),
        description: date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
      };
    }
    const offset = Math.floor(daysBetween(first, date) / 7) * 7;
    const weekStart = addDays(first, offset);
    const weekEnd = addDays(weekStart, 6) > last ? last : addDays(weekStart, 6);
    return {
      key: dayKey(weekStart),
      label: shortDate(weekStart),
      description: `${shortDate(weekStart)} a ${shortDate(weekEnd)}`,
    };
  };

  // Seed empty buckets so quiet days still appear on the axis.
  const step = (cursor: Date) =>
    granularity === "day"
      ? addDays(cursor, 1)
      : granularity === "week"
        ? addDays(cursor, 7)
        : new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);

  for (let cursor = first; cursor <= last; cursor = step(cursor)) {
    const bucket = bucketFor(cursor);
    points.set(bucket.key, { ...bucket, expenses: 0, income: 0 });
  }

  for (const transaction of transactions) {
    const date = startOfDay(new Date(transaction.date));
    if (date < first || date > last) continue;
    const point = points.get(bucketFor(date).key);
    if (!point) continue;
    if (transaction.type === TransactionType.EXPENSE) point.expenses += transaction.amount;
    if (transaction.type === TransactionType.DEPOSIT) point.income += transaction.amount;
  }

  return { granularity, points: [...points.values()] };
}

export function summarizePeriod(transactions: Pick<TrendTransaction, "amount" | "type">[]): PeriodSummary {
  const summary: PeriodSummary = { deposits: 0, expenses: 0, investments: 0, balance: 0 };

  for (const { amount, type } of transactions) {
    if (type === TransactionType.DEPOSIT) summary.deposits += amount;
    else if (type === TransactionType.EXPENSE) summary.expenses += amount;
    else if (type === TransactionType.INVESTMENT) summary.investments += amount;
  }

  summary.balance = summary.deposits - summary.expenses - summary.investments;
  return summary;
}

/**
 * The period right before [start, end] with the same length. A whole calendar month maps to the
 * previous calendar month, which is what people expect when comparing "this month vs last month".
 */
export function previousPeriod(start: Date, end: Date): { start: Date; end: Date } {
  const first = startOfDay(start);
  const last = startOfDay(end);
  const isWholeMonth =
    first.getDate() === 1 &&
    last.getTime() === new Date(first.getFullYear(), first.getMonth() + 1, 0).getTime();

  if (isWholeMonth) {
    return {
      start: new Date(first.getFullYear(), first.getMonth() - 1, 1),
      end: new Date(first.getFullYear(), first.getMonth(), 0),
    };
  }

  const length = daysBetween(first, last) + 1;
  const previousEnd = addDays(first, -1);
  return { start: addDays(previousEnd, -(length - 1)), end: previousEnd };
}

/** Percent change from `previous` to `current`, or null when there is no baseline. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

/** Plain-language comparison used both visually and by screen readers. */
export function describeChange(change: number | null): string {
  if (change === null) return "Sem dados no período anterior para comparar";
  if (change === 0) return "Igual ao período anterior";
  const direction = change > 0 ? "a mais" : "a menos";
  return `${Math.abs(change)}% ${direction} que no período anterior`;
}
