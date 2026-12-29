import { afterEach, expect, it, vi } from "vitest";
import { deliverReminders } from "./worker";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), send: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/supabase/env", () => ({ getSupabaseEnv: () => ({}) }));
vi.mock("./send", () => ({ pushConfiguration: vi.fn(), sendPush: mocks.send }));
afterEach(() => vi.unstubAllEnvs());

it("only sends freshly authorized content and returns counts alone", async () => {
  vi.stubEnv("PUSH_WORKER_SECRET", "a".repeat(64));
  const job = { delivery_id: "one", kind: "habit", p256dh: "fake-key" };
  const content = { ruleId: "rule", preview: { kind: "habit", name: "Private", mode: "check" } };
  mocks.rpc.mockImplementation(async (name, args) => {
    if (name === "claim_push_reminders") return { data: [job, { ...job, delivery_id: "two" }] };
    if (name === "begin_push_preview") return { data: args.delivery === "one" ? content : null };
    if (name === "finish_push_delivery") return { data: null };
    throw new Error("Unexpected RPC");
  });
  mocks.send.mockResolvedValue("accepted");
  expect(await deliverReminders()).toEqual({ accepted: 1, skipped: 1, failed: 0, expired: 0 });
  expect(mocks.send).toHaveBeenCalledExactlyOnceWith(job, "habit", "one", content);
  expect(mocks.rpc).toHaveBeenCalledWith("begin_push_preview", expect.objectContaining({ key_digest: expect.stringMatching(/^[a-f0-9]{64}$/) }));
});
