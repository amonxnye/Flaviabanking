import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeFirestore } from "./fake-firestore";

const h = vi.hoisted(() => ({
  db: null as unknown as FakeFirestore,
  uid: "alice" as string | null,
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/firebase/admin", async () => (await import("./fake-firestore")).fakeAdminModule(() => h.db));
vi.mock("@/lib/session", () => ({ getSessionUid: async () => h.uid }));
vi.mock("@/lib/audit", () => ({ createAuditLog: vi.fn() }));

import { transferFunds } from "@/lib/actions/transfer.actions";

const KEY = "8a6e0804-2bd0-4672-b79d-d97027f9071a";
const input = (over: Partial<Parameters<typeof transferFunds>[0]> = {}) => ({
  idempotencyKey: KEY,
  senderBankId: "accA",
  receiverBankId: "accA2",
  amount: "25000",
  name: "Float for the till",
  ...over,
});
const balance = (id: string) => h.db.col("accounts").get(id)?.balance;

beforeEach(() => {
  h.db = new FakeFirestore();
  h.uid = "alice";
  h.db.col("users").set("alice", { planTier: "free" });
  h.db.col("accounts").set("accA", { userId: "alice", name: "Stanbic", currency: "UGX", balance: 100000 });
  h.db.col("accounts").set("accA2", { userId: "alice", name: "Cash box", currency: "UGX", balance: 0 });
  h.db.col("accounts").set("accUSD", { userId: "alice", name: "Dollar", currency: "USD", balance: 100 });
  h.db.col("accounts").set("accB", { userId: "bob", name: "Bob's", currency: "UGX", balance: 0 });
});

describe("transferFunds", () => {
  it("moves the amount and records the transfer under the idempotency key", async () => {
    expect(await transferFunds(input())).toEqual({ ok: true, transactionId: KEY });
    expect(balance("accA")).toBe(75000);
    expect(balance("accA2")).toBe(25000);
    expect(h.db.col("transactions").get(KEY)).toMatchObject({ senderId: "alice", amount: "25000" });
  });

  it("records a double click only once (D4)", async () => {
    await transferFunds(input());
    expect(await transferFunds(input())).toEqual({ ok: true, transactionId: KEY });
    expect(balance("accA")).toBe(75000);
    expect(h.db.all("transactions")).toHaveLength(1);
  });

  it("does not use a USD cap on UGX amounts", async () => {
    expect((await transferFunds(input({ amount: "90000" }))).ok).toBe(true);
  });

  it.each([
    ["another user's account", { receiverBankId: "accB" }, /your own accounts/],
    ["different currencies", { receiverBankId: "accUSD" }, /same currency/],
    ["more than the balance", { amount: "100001" }, /Not enough money/],
    ["the same account twice", { receiverBankId: "accA" }, /two different accounts/],
  ])("rejects %s and changes nothing", async (_label, over, message) => {
    const res = await transferFunds(input(over));
    expect(res.ok).toBe(false);
    expect((res as { error: string }).error).toMatch(message);
    expect(balance("accA")).toBe(100000);
    expect(h.db.all("transactions")).toHaveLength(0);
  });

  it("requires a session (D2)", async () => {
    h.uid = null;
    expect(await transferFunds(input())).toEqual({ ok: false, error: "Please sign in again." });
  });

  it("enforces the plan's monthly transfer count (D20)", async () => {
    for (let i = 0; i < 5; i++) h.db.col("transactions").set(`old${i}`, { senderId: "alice", createdAt: new Date() });
    const res = await transferFunds(input());
    expect((res as { error: string }).error).toMatch(/limit of 5 transfers/);
  });
});
