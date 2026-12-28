import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeFirestore } from "./fake-firestore";

const h = vi.hoisted(() => ({ db: null as unknown as FakeFirestore }));

vi.mock("@/lib/firebase/admin", async () => (await import("./fake-firestore")).fakeAdminModule(() => h.db));

import { countTransfersThisMonth, getSetupProgress } from "@/lib/usage";

beforeEach(() => {
  h.db = new FakeFirestore();
});

describe("getSetupProgress", () => {
  it("marks only account creation as done for a new user", async () => {
    expect(await getSetupProgress("alice", 0)).toEqual({
      accountCount: 0,
      collectedPayment: false,
      recordedTransfer: false,
    });
  });

  it("counts a collection only once it succeeded", async () => {
    const wallet = h.db.collection("walletTransactions");
    await wallet.add({ userId: "alice", status: "Pending", amount: 1000 });
    expect((await getSetupProgress("alice", 1)).collectedPayment).toBe(false);

    await wallet.add({ userId: "alice", status: "Success", amount: 1000 });
    expect(await getSetupProgress("alice", 1)).toEqual({
      accountCount: 1,
      collectedPayment: true,
      recordedTransfer: false,
    });
  });

  it("counts a transfer the user recorded, not one recorded by someone else", async () => {
    const transfers = h.db.collection("transactions");
    await transfers.add({ senderId: "bob", receiverId: "alice", status: "pending" });
    expect((await getSetupProgress("alice", 1)).recordedTransfer).toBe(false);

    await transfers.add({ senderId: "alice", receiverId: "bob", status: "pending" });
    expect((await getSetupProgress("alice", 1)).recordedTransfer).toBe(true);
  });
});

describe("countTransfersThisMonth", () => {
  it("counts only this month's transfers sent by the user", async () => {
    const transfers = h.db.collection("transactions");
    const lastYear = new Date();
    lastYear.setUTCFullYear(lastYear.getUTCFullYear() - 1);
    await transfers.add({ senderId: "alice", createdAt: new Date() });
    await transfers.add({ senderId: "alice", createdAt: new Date() });
    await transfers.add({ senderId: "alice", createdAt: lastYear });
    await transfers.add({ senderId: "bob", createdAt: new Date() });

    expect(await countTransfersThisMonth("alice")).toBe(2);
  });
});
