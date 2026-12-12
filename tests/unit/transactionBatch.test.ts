import { describe, it, expect, vi, beforeEach } from "vitest";
import { addTransactionsBatch, FIRESTORE_BATCH_LIMIT } from "~/service/transactionService";

const mocks = vi.hoisted(() => {
  class FakeTimestamp {
    constructor(public d: Date) {}
    static fromDate(d: Date) {
      return new FakeTimestamp(d);
    }
    static now() {
      return new FakeTimestamp(new Date());
    }
  }
  return {
    FakeTimestamp,
    commit: vi.fn(),
    set: vi.fn(),
    writeBatch: vi.fn(),
  };
});

vi.mock("~/lib/firebase.js", () => ({ db: () => ({}) }));
vi.mock("firebase/firestore", () => ({
  Timestamp: mocks.FakeTimestamp,
  collection: vi.fn(() => ({})),
  doc: vi.fn(() => ({})),
  writeBatch: mocks.writeBatch,
  addDoc: vi.fn(),
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
  getDocs: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
}));

const input = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    name: `t${index}`,
    amount: 1,
    type: "EXPENSE",
    category: "FOOD",
    paymentMethod: "PIX",
    date: new Date(2026, 0, 1),
  }));

describe("addTransactionsBatch", () => {
  beforeEach(() => {
    mocks.commit.mockReset().mockResolvedValue(undefined);
    mocks.set.mockReset();
    mocks.writeBatch.mockReset().mockImplementation(() => ({ set: mocks.set, commit: mocks.commit }));
  });

  it("saves nothing for an empty list", async () => {
    expect(await addTransactionsBatch("u", [])).toEqual({ saved: 0, failed: false });
    expect(mocks.commit).not.toHaveBeenCalled();
  });

  it("uses one batch for 500 and two for 501", async () => {
    await addTransactionsBatch("u", input(FIRESTORE_BATCH_LIMIT));
    expect(mocks.commit).toHaveBeenCalledTimes(1);

    mocks.commit.mockClear();
    const result = await addTransactionsBatch("u", input(FIRESTORE_BATCH_LIMIT + 1));
    expect(mocks.commit).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ saved: 501, failed: false });
  });

  it("reports partial progress when a later batch fails", async () => {
    mocks.commit.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("boom"));
    const result = await addTransactionsBatch("u", input(501));
    expect(result).toEqual({ saved: 500, failed: true });
  });
});
