import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeFirestore } from "./fake-firestore";

const h = vi.hoisted(() => ({
  db: null as unknown as FakeFirestore,
  verifySessionCookie: vi.fn(),
  createAuditLog: vi.fn(),
  resolveAction: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: () => ({ get: () => ({ value: "cookie" }) }) }));
vi.mock("@/lib/firebase/admin", async () =>
  (await import("./fake-firestore")).fakeAdminModule(() => h.db, () => ({ verifySessionCookie: h.verifySessionCookie }))
);
vi.mock("@/lib/audit", () => ({ createAuditLog: h.createAuditLog }));
vi.mock("@/lib/actions/user.actions", () => ({ getLoggedInUser: async () => ({ $id: "alice" }) }));
vi.mock("@/lib/agentstudio/client", async (orig) => ({
  ...(await orig<typeof import("@/lib/agentstudio/client")>()),
  isAssistantConfigured: () => true,
  resolveAction: h.resolveAction,
}));

import { getSessionUid } from "@/lib/session";
import { resolveAssistantAction } from "@/lib/actions/assistant.actions";
import { signConversation } from "@/lib/agentstudio/security";
import { StudioError } from "@/lib/agentstudio/client";

beforeEach(() => {
  h.db = new FakeFirestore();
  vi.clearAllMocks();
});

describe("session (D27)", () => {
  it("checks for revoked sessions, so logout ends copied cookies", async () => {
    h.verifySessionCookie.mockResolvedValue({ uid: "alice" });
    await getSessionUid();
    expect(h.verifySessionCookie).toHaveBeenCalledWith("cookie", true);
  });

  it("treats a revoked cookie as signed out", async () => {
    h.verifySessionCookie.mockRejectedValue(Object.assign(new Error("revoked"), { code: "auth/session-cookie-revoked" }));
    expect(await getSessionUid()).toBeNull();
  });
});

describe("assistant action card (D28)", () => {
  const token = () => signConversation("alice", "conv1");

  it("closes the card when the action was already completed", async () => {
    h.resolveAction.mockRejectedValue(new StudioError("done", "conflict"));
    expect(await resolveAssistantAction(token(), "a1", "confirm")).toMatchObject({ ok: false, settled: true });
  });

  it("closes the card when we cannot tell whether it ran", async () => {
    h.resolveAction.mockRejectedValue(new StudioError("slow", "timeout"));
    expect(await resolveAssistantAction(token(), "a1", "confirm")).toMatchObject({ ok: false, settled: true });
  });

  it("lets the customer retry when the assistant was busy", async () => {
    h.resolveAction.mockRejectedValue(new StudioError("busy", "busy"));
    expect(await resolveAssistantAction(token(), "a1", "confirm")).toMatchObject({ ok: false, settled: false });
  });
});
