import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeFirestore } from "./fake-firestore";

const h = vi.hoisted(() => ({
  db: null as unknown as FakeFirestore,
  uid: "alice" as string | null,
  auth: { verifyIdToken: vi.fn(), deleteUser: vi.fn() },
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/firebase/admin", async () =>
  (await import("./fake-firestore")).fakeAdminModule(() => h.db, () => h.auth)
);
vi.mock("@/lib/session", () => ({
  getSessionUid: async () => h.uid,
  createSessionCookie: vi.fn(),
  clearSessionCookie: vi.fn(),
}));
vi.mock("@/lib/audit", () => ({ createAuditLog: vi.fn() }));

import { signIn, signUp } from "@/lib/actions/user.actions";

const signUpInput = {
  idToken: "tok",
  email: "alice@example.com",
  firstName: "Alice",
  lastName: "Ng",
  organization: "Ng Clinic",
};

beforeEach(() => {
  h.db = new FakeFirestore();
  h.uid = "alice";
  Object.values(h.auth).forEach((f) => f.mockReset());
  h.auth.verifyIdToken.mockResolvedValue({ uid: "alice", email: "alice@example.com" });
  h.auth.deleteUser.mockResolvedValue(undefined);
});

describe("sign-up (D23, D24)", () => {
  it("never deletes a login that already has a profile", async () => {
    h.db.col("users").set("alice", { email: "alice@example.com" });
    const res = await signUp(signUpInput);
    expect(res).toEqual({ error: "An account with this email already exists. Please sign in." });
    expect(h.auth.deleteUser).not.toHaveBeenCalled();
  });

  it("removes the new login if sign-up fails before the profile is saved", async () => {
    const queryProto = Object.getPrototypeOf(h.db.collection("users"));
    const refProto = Object.getPrototypeOf(queryProto.doc.call(h.db.collection("users"), "x"));
    vi.spyOn(refProto, "set").mockRejectedValueOnce(new Error("write failed"));
    const res = await signUp(signUpInput);
    expect(res).toHaveProperty("error");
    expect(h.auth.deleteUser).toHaveBeenCalledWith("alice");
  });

  it("finishes a sign-up whose login exists but whose profile does not", async () => {
    const res = await signUp(signUpInput);
    expect(res).toMatchObject({ $id: "alice", firstName: "Alice" });
    expect(h.db.col("users").get("alice")).toBeDefined();
  });

  it("stores only the sign-up fields, never a plan or other extras", async () => {
    await signUp({ ...signUpInput, planTier: "enterprise", ssn: "1234" } as never);
    const saved = h.db.col("users").get("alice")!;
    expect(saved).toMatchObject({ email: "alice@example.com", firstName: "Alice", organization: "Ng Clinic" });
    expect(saved).not.toHaveProperty("planTier");
    expect(saved).not.toHaveProperty("ssn");
  });

  it("points a login without a profile back to sign-up", async () => {
    const res = await signIn({ idToken: "tok" });
    expect((res as { error: string }).error).toMatch(/Go to Sign up/);
  });
});
