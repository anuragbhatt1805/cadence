# Cadence Benchmark Harness

This is a plain Node.js harness for the Section 6 benchmark. It uses the
running REST API, mints an isolated JWT from `cadence-infra/.env`, seeds data
directly in Postgres, and reads persisted rows back through the public API.

```bash
node generate.js                 # only before fixtures are frozen
node seed.js
node run-text.js --pilot 20
node run-forms.js
node run-text.js
node run-export.js
node score.js --report a
node seed.js --teardown
```

The full text run is intentionally sequential with 300 ms spacing for the
local `ornith:9b` model. Results are written beside the scripts and the
baseline report is written at the repository root. Fixtures are deterministic
and must not be regenerated between Report A and Report B.
