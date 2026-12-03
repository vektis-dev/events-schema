# Changelog

All notable changes to `@vektis-io/events-schema` are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning follows [Semver](https://semver.org/).

## v1.1.1 — Unreleased

Fix: reject NUL (`\u0000`) characters in event strings. Postgres `text` and `jsonb` cannot store them, so a single NUL made the server's batch insert fail after it had already answered `202`, losing every event in that batch.

### Fixed

- `feature_id`, `customer_id`, `user_id`, `action`, property keys, and string property values now fail validation when they contain `\u0000`. The issue path names the field (for example `["events", 1, "customer_id"]`).

### Constraint impact

- Payloads that contain NUL now return a validation error instead of being accepted and then lost. No other payload changes behavior.

## v1.1.0 — 2026-05-11

Additive: optional `key` field on `TrackEventsPayload`. Lets the browser SDK send the API key in the request body (alongside `events`) instead of a URL query string on the `sendBeacon` path. Existing payloads without `key` continue to validate.

### Added

- `trackEventsSchema.key` — optional `string` (1–128 chars). Consumed by vanalytics as a third key source (header → body → query precedence).

### Constraint impact

- No breaking change. Server and SDK behavior with `key` absent is unchanged.

## v1.0.0 — TBD

Initial release. Extracted from `vanalytics/server/src/validators/event.schema.ts` (schema-as-of-2026-04-23) per [VEK-342](https://linear.app/vektis/issue/VEK-342).

### Public API

- **Values:** `EVENT_TYPES`, `NON_BILLABLE_EVENT_TYPES`, `trackingEventSchema`, `trackEventsSchema`
- **Types:** `EventType`, `TrackingEvent`, `TrackEventsPayload`
- **Sub-export:** `@vektis-io/events-schema/fixtures` — `validFixture`, `validBatchFixture`

### Contract

- `EVENT_TYPES`: `feature.used`, `feature.engagement`, `session.active`, `feature.first_use`, `customer.identified`
- `NON_BILLABLE_EVENT_TYPES`: `customer.identified`
- `feature.*` events require `feature_id`; `customer.identified` does not.
- Properties: max 50 keys, key length ≤64 chars, string-value length ≤1024 chars, total JSON ≤8KB.
- Timestamp window: 7 days past to 1 hour future.
- Batch size: 1–100 events.

### Build artifacts

- ESM (`dist/index.js`) + CJS (`dist/index.cjs`) + types (`dist/index.d.ts`)
- Same dual format for the `./fixtures` sub-export

### Constraints

- Peer dep: `zod ^4.0.0`
- Engines: Node `>=20`
- Zero runtime dependencies
