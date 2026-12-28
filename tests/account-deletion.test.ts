import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeFirestore } from "./fake-firestore";

const h = vi.hoisted(() => ({
  db: null as unknown as FakeFirestore,
  deleteUser: vi.fn(),
}));

vi.mock("@/lib/firebase/admin", async () =>
  (await import("./fake-firestore")).fakeAdminModule(() => h.db, () => ({ deleteUser: h.deleteUser }))
);
vi.mock("@/lib/session", () => ({ getSessionUid: async () => "alice", clearSessionCookie: vi.fn() }));

import { deleteUserAccount } from "@/lib/actions/settings.actions";

beforeEach(() => {
  h.db = new FakeFirestore();
  vi.clearAllMocks();
  h.db.col("users").set("alice", { email: "alice@example.com" });
  h.db.col("accounts").set("accA", { userId: "alice" });
  h.db.col("accounts").set("accA2", { userId: "alice" });
  h.db.col("accounts").set("accB", { userId: "bob" });
  h.db.col("transactions").set("t1", { senderBankId: "accA", receiverBankId: "accA2" });
  h.db.col("transactions").set("t2", { senderBankId: "accB", receiverBankId: "accB" });
  h.db.col("walletTransactions").set("w1", { userId: "alice" });
  h.db.col("walletTransactions").set("w2", { userId: "bob" });
});

describe("deleteUserAccount (D21, D22)", () => {
  it("deletes the user's profile, accounts, transfers, wallet and login", async () => {
    await deleteUserAccount("alice");

    expect(h.db.col("users").has("alice")).toBe(false);
    expect(h.db.col("accounts").has("accA")).toBe(false);
    expect(h.db.col("accounts").has("accA2")).toBe(false);
    expect(h.db.col("transactions").has("t1")).toBe(false);
    expect(h.db.col("walletTransactions").has("w1")).toBe(false);
    expect(h.deleteUser).toHaveBeenCalledWith("alice");
  });

  it("keeps other users' data", async () => {
    await deleteUserAccount("alice");
    expect(h.db.col("accounts").has("accB")).toBe(true);
    expect(h.db.col("transactions").has("t2")).toBe(true);
    expect(h.db.col("walletTransactions").has("w2")).toBe(true);
  });

  it("deletes the login last, so a failed run can be retried", async () => {
    const queryProto = Object.getPrototypeOf(h.db.collection("x"));
    vi.spyOn(queryProto, "get").mockRejectedValueOnce(new Error("firestore down"));
    await expect(deleteUserAccount("alice")).rejects.toThrow();
    expect(h.deleteUser).not.toHaveBeenCalled();
    expect(h.db.col("users").has("alice")).toBe(true);
  });
});
