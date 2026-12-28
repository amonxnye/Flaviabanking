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

import { createAccount, deleteAccount, getAccount, getAccounts } from "@/lib/actions/account.actions";

const newAccount = { name: "Cash box", institution: "Own", type: "depository" as const, currency: "UGX", balance: 50000 };

beforeEach(() => {
  h.db = new FakeFirestore();
  h.uid = "alice";
  h.db.col("users").set("alice", { planTier: "free" });
  h.db.col("accounts").set("accA", { userId: "alice", name: "Stanbic", institution: "Stanbic", type: "depository", currency: "UGX", balance: 100000 });
  h.db.col("accounts").set("accB", { userId: "bob", name: "Bob's", institution: "Centenary", type: "depository", currency: "UGX", balance: 5 });
  h.db.col("transactions").set("t1", { senderBankId: "accA", receiverBankId: "accA2", amount: "10", name: "Float" });
});

describe("account access (D2)", () => {
  it("lists only the signed-in user's accounts", async () => {
    const res = await getAccounts({ userId: "alice" });
    expect(res.data.map((a: Account) => a.id)).toEqual(["accA"]);
    expect(res.totalCurrentBalance).toBe(100000);
  });

  it("returns nothing when asked for another user's accounts", async () => {
    expect((await getAccounts({ userId: "bob" })).data).toEqual([]);
  });

  it("does not read another user's account by id", async () => {
    expect(await getAccount({ accountId: "accB" })).toEqual({ data: null, transactions: [] });
  });

  it("shows an owned account's transfers as completed", async () => {
    const res = await getAccount({ accountId: "accA" });
    expect(res.transactions[0]).toMatchObject({ id: "t1", type: "debit", transferStatus: "processed" });
  });
});

describe("account writes", () => {
  it("returns an error instead of throwing when signed out", async () => {
    h.uid = null;
    expect(await createAccount(newAccount)).toEqual({ error: "Please sign in again." });
  });

  it("enforces the plan's account limit", async () => {
    expect(await createAccount(newAccount)).toHaveProperty("id");
    const res = await createAccount(newAccount);
    expect(res.error).toMatch(/allows up to 2/);
  });

  it("cannot delete another user's account", async () => {
    expect(await deleteAccount("accB")).toEqual({ error: "Account not found." });
    expect(h.db.col("accounts").has("accB")).toBe(true);
  });
});
