import { describe, it, expect } from "vitest";
import {
  EMPTY_FILTERS,
  countActiveFilters,
  filterTransactions,
  groupByDay,
  toDayKey,
  type FilterableTransaction,
} from "~/lib/transactionFilters";

const make = (overrides: Partial<FilterableTransaction>): FilterableTransaction => ({
  id: Math.random().toString(),
  date: new Date(2026, 7, 5),
  name: "Mercado",
  type: "EXPENSE",
  category: "Alimentação",
  paymentMethod: "PIX",
  amount: -50,
  tags: [],
  ...overrides,
});

const data = [
  make({ id: "1", name: "Padaria Pão", date: new Date(2026, 7, 5), tags: ["cafe"] }),
  make({ id: "2", name: "Salário", type: "DEPOSIT", category: "Salário", amount: 3000, date: new Date(2026, 7, 1) }),
  make({ id: "3", name: "Uber", category: "Transporte", paymentMethod: "CREDIT_CARD", date: new Date(2026, 6, 20) }),
];

describe("filterTransactions", () => {
  it("returns everything with empty filters", () => {
    expect(filterTransactions(data, EMPTY_FILTERS)).toHaveLength(3);
  });

  it("searches name, category, tags and date ignoring accents and case", () => {
    expect(filterTransactions(data, { ...EMPTY_FILTERS, search: "PAO" }).map((t) => t.id)).toEqual(["1"]);
    expect(filterTransactions(data, { ...EMPTY_FILTERS, search: "salario" }).map((t) => t.id)).toEqual(["2"]);
    expect(filterTransactions(data, { ...EMPTY_FILTERS, search: "cafe" }).map((t) => t.id)).toEqual(["1"]);
    expect(filterTransactions(data, { ...EMPTY_FILTERS, search: "20/07/2026" }).map((t) => t.id)).toEqual(["3"]);
  });

  it("combines type, category and payment method filters", () => {
    expect(filterTransactions(data, { ...EMPTY_FILTERS, type: "DEPOSIT" }).map((t) => t.id)).toEqual(["2"]);
    expect(filterTransactions(data, { ...EMPTY_FILTERS, category: "Transporte" }).map((t) => t.id)).toEqual(["3"]);
    expect(
      filterTransactions(data, { ...EMPTY_FILTERS, type: "EXPENSE", paymentMethod: "CREDIT_CARD" }).map((t) => t.id)
    ).toEqual(["3"]);
  });

  it("applies an inclusive date range", () => {
    const result = filterTransactions(data, { ...EMPTY_FILTERS, from: "2026-08-01", to: "2026-08-05" });
    expect(result.map((t) => t.id)).toEqual(["1", "2"]);
  });
});

describe("countActiveFilters", () => {
  it("counts non-empty fields", () => {
    expect(countActiveFilters(EMPTY_FILTERS)).toBe(0);
    expect(countActiveFilters({ ...EMPTY_FILTERS, search: "x", type: "EXPENSE", from: "2026-01-01" })).toBe(3);
  });
});

describe("groupByDay", () => {
  const today = new Date(2026, 7, 5);

  it("groups by day, newest first, with friendly labels and signed totals", () => {
    const groups = groupByDay(
      [
        make({ id: "a", date: new Date(2026, 7, 5), amount: -10 }),
        make({ id: "b", date: new Date(2026, 7, 5), amount: -5 }),
        make({ id: "c", date: new Date(2026, 7, 4), type: "DEPOSIT", amount: 100 }),
        make({ id: "d", date: new Date(2026, 6, 1), amount: -1 }),
      ],
      today
    );

    expect(groups.map((g) => g.key)).toEqual(["2026-08-05", "2026-08-04", "2026-07-01"]);
    expect(groups[0].label).toBe("Hoje");
    expect(groups[1].label).toBe("Ontem");
    expect(groups[0].total).toBe(-15);
    expect(groups[1].total).toBe(100);
    expect(groups[0].items).toHaveLength(2);
  });

  it("builds day keys from local parts", () => {
    expect(toDayKey(new Date(2026, 0, 9))).toBe("2026-01-09");
  });
});
