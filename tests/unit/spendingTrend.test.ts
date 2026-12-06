import { describe, it, expect } from "vitest";
import {
  buildSpendingTrend,
  chooseGranularity,
  describeChange,
  percentChange,
  previousPeriod,
  summarizePeriod,
} from "~/lib/spendingTrend";

const tx = (y: number, m: number, d: number, amount: number, type = "EXPENSE") => ({
  date: new Date(y, m - 1, d),
  amount,
  type,
});

describe("chooseGranularity", () => {
  it("picks day, week and month by range length", () => {
    expect(chooseGranularity(new Date(2026, 7, 1), new Date(2026, 7, 31))).toBe("day");
    expect(chooseGranularity(new Date(2026, 5, 1), new Date(2026, 7, 31))).toBe("week");
    expect(chooseGranularity(new Date(2026, 0, 1), new Date(2026, 11, 31))).toBe("month");
  });
});

describe("buildSpendingTrend", () => {
  it("creates one bucket per day, including empty days", () => {
    const { granularity, points } = buildSpendingTrend(
      [tx(2026, 8, 2, 10), tx(2026, 8, 2, 5), tx(2026, 8, 4, 7), tx(2026, 8, 4, 100, "DEPOSIT")],
      new Date(2026, 7, 1),
      new Date(2026, 7, 5)
    );
    expect(granularity).toBe("day");
    expect(points.map((p) => p.expenses)).toEqual([0, 15, 0, 7, 0]);
    expect(points[3].income).toBe(100);
  });

  it("groups by week for medium ranges and by month for long ranges", () => {
    const weekly = buildSpendingTrend([tx(2026, 7, 10, 1), tx(2026, 7, 20, 2)], new Date(2026, 5, 1), new Date(2026, 7, 31));
    expect(weekly.granularity).toBe("week");
    expect(weekly.points.reduce((sum, p) => sum + p.expenses, 0)).toBe(3);

    const monthly = buildSpendingTrend([tx(2026, 2, 10, 4), tx(2026, 3, 1, 6)], new Date(2026, 0, 1), new Date(2026, 11, 31));
    expect(monthly.granularity).toBe("month");
    expect(monthly.points).toHaveLength(12);
    expect(monthly.points[1].expenses).toBe(4);
    expect(monthly.points[2].expenses).toBe(6);
  });

  it("ignores transactions outside the range and investments", () => {
    const { points } = buildSpendingTrend(
      [tx(2026, 7, 31, 99), tx(2026, 8, 2, 5, "INVESTMENT")],
      new Date(2026, 7, 1),
      new Date(2026, 7, 3)
    );
    expect(points.every((p) => p.expenses === 0)).toBe(true);
  });
});

describe("summarizePeriod", () => {
  it("applies the signed-amount convention", () => {
    expect(
      summarizePeriod([
        { amount: 1000, type: "DEPOSIT" },
        { amount: 300, type: "EXPENSE" },
        { amount: 200, type: "INVESTMENT" },
      ])
    ).toEqual({ deposits: 1000, expenses: 300, investments: 200, balance: 500 });
  });
});

describe("previousPeriod", () => {
  it("maps a whole calendar month to the previous month", () => {
    const { start, end } = previousPeriod(new Date(2026, 2, 1), new Date(2026, 2, 31));
    expect(start).toEqual(new Date(2026, 1, 1));
    expect(end).toEqual(new Date(2026, 1, 28));
  });

  it("uses an equally long window for custom ranges", () => {
    const { start, end } = previousPeriod(new Date(2026, 7, 10), new Date(2026, 7, 16));
    expect(start).toEqual(new Date(2026, 7, 3));
    expect(end).toEqual(new Date(2026, 7, 9));
  });
});

describe("percentChange and describeChange", () => {
  it("returns null without a baseline and rounds otherwise", () => {
    expect(percentChange(10, 0)).toBeNull();
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(50, 100)).toBe(-50);
  });

  it("describes the change in words", () => {
    expect(describeChange(null)).toMatch(/Sem dados/);
    expect(describeChange(0)).toMatch(/Igual/);
    expect(describeChange(12)).toBe("12% a mais que no período anterior");
    expect(describeChange(-5)).toBe("5% a menos que no período anterior");
  });
});
