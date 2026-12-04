import { describe, it, expect } from "vitest";
import { trackingEventSchema, trackEventsSchema } from "./index.js";
import { randomUUID } from "node:crypto";

function validEvent(overrides: Record<string, unknown> = {}) {
  return {
    event_id: randomUUID(),
    event_type: "feature.used" as const,
    feature_id: "feat-123",
    customer_id: "cust-456",
    ...overrides,
  };
}

describe("trackingEventSchema", () => {
  it("accepts a valid feature event", () => {
    const result = trackingEventSchema.safeParse(validEvent());
    expect(result.success).toBe(true);
  });

  it("accepts a customer.identified event without feature_id", () => {
    const result = trackingEventSchema.safeParse(
      validEvent({ event_type: "customer.identified", feature_id: undefined })
    );
    expect(result.success).toBe(true);
  });

  it("rejects feature.* event without feature_id", () => {
    const result = trackingEventSchema.safeParse(
      validEvent({ feature_id: undefined })
    );
    expect(result.success).toBe(false);
  });

  it("rejects invalid event_type", () => {
    const result = trackingEventSchema.safeParse(
      validEvent({ event_type: "invalid.type" })
    );
    expect(result.success).toBe(false);
  });

  it("rejects non-uuid event_id", () => {
    const result = trackingEventSchema.safeParse(
      validEvent({ event_id: "not-a-uuid" })
    );
    expect(result.success).toBe(false);
  });

  it("accepts valid timestamp", () => {
    const result = trackingEventSchema.safeParse(
      validEvent({ timestamp: new Date().toISOString() })
    );
    expect(result.success).toBe(true);
  });

  it("rejects timestamp more than 7 days in the past", () => {
    const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
    const result = trackingEventSchema.safeParse(
      validEvent({ timestamp: old })
    );
    expect(result.success).toBe(false);
  });

  it("rejects timestamp more than 1 hour in the future", () => {
    const future = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const result = trackingEventSchema.safeParse(
      validEvent({ timestamp: future })
    );
    expect(result.success).toBe(false);
  });

  it("accepts properties with valid keys and values", () => {
    const result = trackingEventSchema.safeParse(
      validEvent({ properties: { plan: "pro", count: 5, active: true } })
    );
    expect(result.success).toBe(true);
  });

  it("rejects properties with key longer than 64 chars", () => {
    const longKey = "a".repeat(65);
    const result = trackingEventSchema.safeParse(
      validEvent({ properties: { [longKey]: "value" } })
    );
    expect(result.success).toBe(false);
  });

  it("rejects properties with string value longer than 1024 chars", () => {
    const result = trackingEventSchema.safeParse(
      validEvent({ properties: { key: "x".repeat(1025) } })
    );
    expect(result.success).toBe(false);
  });

  it("rejects properties with more than 50 keys", () => {
    const props: Record<string, string> = {};
    for (let i = 0; i < 51; i++) {
      props[`key_${i}`] = "val";
    }
    const result = trackingEventSchema.safeParse(
      validEvent({ properties: props })
    );
    expect(result.success).toBe(false);
  });

  it("rejects properties exceeding 8KB", () => {
    const props: Record<string, string> = {};
    for (let i = 0; i < 10; i++) {
      props[`k${i}`] = "x".repeat(1000);
    }
    const result = trackingEventSchema.safeParse(
      validEvent({ properties: props })
    );
    expect(result.success).toBe(false);
  });
});

describe("trackEventsSchema", () => {
  it("accepts a batch of 1-100 events", () => {
    const result = trackEventsSchema.safeParse({
      events: [validEvent(), validEvent()],
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty events array", () => {
    const result = trackEventsSchema.safeParse({ events: [] });
    expect(result.success).toBe(false);
  });

  it("rejects more than 100 events", () => {
    const events = Array.from({ length: 101 }, () => validEvent());
    const result = trackEventsSchema.safeParse({ events });
    expect(result.success).toBe(false);
  });

  it("rejects entire batch if one event is invalid", () => {
    const result = trackEventsSchema.safeParse({
      events: [validEvent(), validEvent({ event_id: "bad" })],
    });
    expect(result.success).toBe(false);
  });

  it("accepts a batch with an optional `key` field", () => {
    const result = trackEventsSchema.safeParse({
      events: [validEvent()],
      key: "vk_pub_prd_abc123",
    });
    expect(result.success).toBe(true);
  });

  it("accepts a batch without a `key` field", () => {
    const result = trackEventsSchema.safeParse({
      events: [validEvent()],
    });
    expect(result.success).toBe(true);
  });

  it("rejects an empty `key` string", () => {
    const result = trackEventsSchema.safeParse({
      events: [validEvent()],
      key: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a `key` longer than 128 characters", () => {
    const result = trackEventsSchema.safeParse({
      events: [validEvent()],
      key: "k".repeat(129),
    });
    expect(result.success).toBe(false);
  });
});

describe("NUL characters", () => {
  it.each([
    ["feature_id", { feature_id: "feat\u0000" }, ["feature_id"]],
    ["customer_id", { customer_id: "cust\u0000" }, ["customer_id"]],
    ["user_id", { user_id: "\u0000user" }, ["user_id"]],
    ["action", { action: "cl\u0000ick" }, ["action"]],
    ["property value", { properties: { a: "x\u0000y" } }, ["properties", "a"]],
    ["property key", { properties: { "a\u0000": "x" } }, ["properties", "a\u0000"]],
  ])("rejects NUL in %s and names the field", (_name, overrides, path) => {
    const result = trackingEventSchema.safeParse(validEvent(overrides));
    expect(result.success).toBe(false);
    // Record-key failures nest the refine message under an "invalid_key" issue.
    const issue = result.error!.issues.find((i) =>
      JSON.stringify(i).includes("NUL")
    );
    expect(issue).toBeDefined();
    expect(issue!.path.slice(0, path.length)).toEqual(path);
  });

  it("rejects the whole batch when one event carries a NUL", () => {
    const result = trackEventsSchema.safeParse({
      events: [validEvent(), validEvent({ customer_id: "c\u0000" }), validEvent()],
    });
    expect(result.success).toBe(false);
    expect(result.error!.issues[0]!.path).toEqual(["events", 1, "customer_id"]);
  });

  it("still accepts other control and unicode characters", () => {
    const result = trackingEventSchema.safeParse(
      validEvent({ customer_id: "tab\there ✓", properties: { k: "line\nbreak" } })
    );
    expect(result.success).toBe(true);
  });
});
