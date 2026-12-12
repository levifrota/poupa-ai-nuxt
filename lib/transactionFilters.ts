export interface FilterableTransaction {
  id: string;
  date: Date | string;
  name: string;
  type: string;
  /** Human-readable category label shown in the list. */
  category: string;
  paymentMethod: string;
  amount: number;
  tags?: string[];
}

export interface TransactionFilters {
  search: string;
  type: string;
  category: string;
  paymentMethod: string;
  /** Inclusive lower bound, "YYYY-MM-DD" (the value of <input type="date">). */
  from: string;
  /** Inclusive upper bound, "YYYY-MM-DD". */
  to: string;
}

export const EMPTY_FILTERS: TransactionFilters = {
  search: "",
  type: "",
  category: "",
  paymentMethod: "",
  from: "",
  to: "",
};

const pad = (value: number) => String(value).padStart(2, "0");

export function toDayKey(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function countActiveFilters(filters: TransactionFilters): number {
  return (Object.keys(EMPTY_FILTERS) as (keyof TransactionFilters)[]).filter(
    (key) => filters[key].trim() !== ""
  ).length;
}

function matchesSearch(transaction: FilterableTransaction, term: string): boolean {
  if (!term) return true;
  const needle = normalize(term.trim());
  const haystack = [
    transaction.name,
    transaction.category,
    toDayKey(transaction.date).split("-").reverse().join("/"),
    ...(transaction.tags ?? []),
  ];
  return haystack.some((value) => normalize(value).includes(needle));
}

/** Applies every active filter. All filters combine with AND. */
export function filterTransactions<T extends FilterableTransaction>(
  transactions: T[],
  filters: TransactionFilters
): T[] {
  return transactions.filter((transaction) => {
    if (filters.type && transaction.type !== filters.type) return false;
    if (filters.category && transaction.category !== filters.category) return false;
    if (filters.paymentMethod && transaction.paymentMethod !== filters.paymentMethod) return false;

    const day = toDayKey(transaction.date);
    if (filters.from && day < filters.from) return false;
    if (filters.to && day > filters.to) return false;

    return matchesSearch(transaction, filters.search);
  });
}

export interface DayGroup<T> {
  key: string;
  label: string;
  /** Net total of the day: deposits minus expenses (amounts are signed in the list). */
  total: number;
  items: T[];
}

function dayLabel(key: string, today: Date): string {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const diff = Math.round(
    (new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - date.getTime()) /
      86_400_000
  );
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return date.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    ...(date.getFullYear() !== today.getFullYear() && { year: "numeric" }),
  });
}

/** Groups by calendar day, newest first. Items keep their incoming order inside a day. */
export function groupByDay<T extends FilterableTransaction>(
  transactions: T[],
  today: Date = new Date()
): DayGroup<T>[] {
  const groups = new Map<string, DayGroup<T>>();

  for (const transaction of transactions) {
    const key = toDayKey(transaction.date);
    const group = groups.get(key) ?? { key, label: dayLabel(key, today), total: 0, items: [] };
    group.items.push(transaction);
    group.total += transaction.type === "DEPOSIT" ? Math.abs(transaction.amount) : -Math.abs(transaction.amount);
    groups.set(key, group);
  }

  return [...groups.values()].sort((a, b) => (a.key < b.key ? 1 : -1));
}
