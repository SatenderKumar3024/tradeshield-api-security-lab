# TradeShield — architecture, threat model and verification

[Home](../README.md) · [Visual system map](architecture.svg) · [Interactive lab source](index.html)

**Scope:** implemented, single-process synthetic lab. This is not a hardened exchange gateway. The two processing lanes share one JS event loop; the model is dequeued after the decision, not deployed as an independently scalable service. Production OAuth/OIDC, TLS, durable evidence and real trading are not implemented.

## 1. Context, high-level architecture and trust boundaries

[![System map](architecture.svg)](architecture.svg)

| Boundary | Implemented | Production extension |
|---|---|---|
| Untrusted client to gateway | Loopback REST, 4 KiB body cap, field allowlist, fictional bearer lookup | TLS/mTLS, verified OIDC access tokens, resource server validation |
| Identity to account | Trusted in-memory role and account mapping, per-order ownership | Keycloak, PKCE and service credentials, revocation |
| Gateway to exchange | Deterministic checks before one synchronous in-memory reservation | Independently available risk service, atomic durable transaction |
| Gateway to AI | Bounded telemetry queue, after-decision model inference | Durable event stream, isolated worker, authenticated consumer |
| Analytics to administrator | Review recommendation only, no write authority | Human-approved independent response policy and audit |

The browser is an educational sandbox, not an authoritative security boundary. The Node REST instance has separate state and never trusts the UI's result. Static GitHub Pages cannot host the REST server. No external MarketSentinel or QuantSOC integration has been activated.

## 2. Internal component responsibility matrix

| Component | File / symbol | Input | Processing | Output / failure |
|---|---|---|---|---|
| Synthetic clients | engine.mjs / Lab.request | Scenario selection | Construct fictional request | Request fixture |
| Gateway | engine.mjs / Lab.handle | Request | Ordered validation and trace | HTTP-like status, allow/deny |
| Transport | server.mjs | HTTP request | Loopback, size cap, known fields | Parsed request or 4xx |
| Identity | engine.mjs / identities | Synthetic token | Trusted role/account lookup | Identity or 401/503 |
| Authorization | Lab.handle | Identity, operation, resource | Account, role, object owner | Permit or 403/404 |
| Rate/schema | Lab.handle | Event window, fields | Count recent events; exact integer checks | 429/400 |
| Idempotency | Lab.keys | Identity, path, key, payload | Scoped fingerprint and stored original outcome | Replay or 409 |
| Risk | risk | Quantity, integer price, multiplier, exposure | Limits and price collar | Pass or 422 |
| Exchange and reconciliation | Lab.orders / exposure | Valid order or cancellation | Synchronous reservation/release | Accepted/cancelled order |
| Telemetry | Lab.events / queue | Decision | Bounded append, count overflow | Correlated trace |
| Model | model / analyzeNext | Recent count, rejection fraction | Seeded isolation forest by role | Score or unavailable |
| Review | Lab.alerts | Score and denial fraction | Validation-selected hybrid | Review recommendation |
| UI | index.html | Actual trace and model result | Replay, charts, controls | Live-like local visualization |
| API | server.mjs | Local HTTP | Invoke same engine, return filtered fields | Local simulated response |
| QA | tests/engine.test.mjs / CI | Fixtures | Assertions and HTTP smoke | Fail pipeline on regression |

## 3. End-to-end pipeline and request lifecycle

Editable sequence source (plain text to avoid GitHub rich-render failures):

~~~text
sequenceDiagram
  participant C as Synthetic client
  participant G as Gateway
  participant R as Deterministic risk
  participant X as Synthetic exchange
  participant Q as Telemetry queue
  participant M as Model
  C->>G: Request and fixture credential
  G->>G: Identity, authorization, schema, rate, idempotency
  alt Mandatory check fails
    G-->>C: Deny; later execution skipped
  else New eligible order
    G->>R: Integer cents and gross reservation
    alt Risk fails or state unavailable
      R-->>G: Reject
      G-->>C: 422 or 503
    else All checks pass
      G->>X: Reserve and accept atomically within event loop
      G-->>C: 201 and order ID
    end
  end
  G->>Q: Correlated decision event
  Q->>M: Separate dequeue after decision
  M-->>Q: Score / unavailable / review recommendation
~~~

Idempotent replay returns 200 with the original accepted order snapshot; it does not re-execute or create a new reservation. A changed payload under the same key returns 409. Rate limiting precedes idempotency. No real cryptographic anti-replay claim.

### Worked journey

One synthetic human order: quantity 2 contracts, price 250,000 cents/oz, multiplier 10 oz. Existing exposure 2,000,000 cents. Maximum quantity 4; maximum order notional 7,500,000 cents; gross cap 10,000,000 cents; price collar +/-5% around 250,000 cents.

- Notional = 2 * 250,000 * 10 = 5,000,000 cents = USD 50,000.
- Projected exposure = existing + outstanding + notional = USD 70,000.
- Remaining capacity = USD 30,000; utilization = 70%.
- Accepted order reserves notional. A second identical key returns the original order. A different key may breach exposure. Cancellation releases the reservation.

No fills or partial fills exist in this initial implementation. Accepted orders represent outstanding reservations, not positions, margin, PnL or maximum potential loss.

## 4. Decision, states, feedback and failures

~~~text
Request -> received -> mandatory controls -> allowed or denied
Allowed new order -> ACCEPTED -> CANCELLED
Accepted duplicate -> original snapshot (no transition)
Every decision -> bounded telemetry -> model score or unavailable
Validation-selected rule OR forest score -> review record only
Cancellation -> lower reserved exposure -> next risk check
Reset/restart -> empty in-memory maps -> initial fixtures
~~~

Transport stage is explicitly a fixture. A denial skips all later execution stages but still attempts telemetry enqueue. Identity or risk unavailable blocks new applicable requests. ML unavailable does not affect deterministic processing. Queue saturation increments a drop counter; this is not production-grade guaranteed audit. State is lost on restart and no recovery/reconciliation with an external venue exists.

## 5. Storage and retention

| Entity | Key / relationships | Bound |
|---|---|---|
| Synthetic identity | Token -> identity -> account, role | Three valid fixture identities |
| Order | Order ID -> owning account, notional, state | 2,000 records per reset |
| Idempotency | Identity + endpoint + key -> payload and accepted snapshot | One per accepted order |
| Event | Correlation ID -> trace, order/risk, decision | Last 200 |
| Queue | Event -> pending model work | 256, drops counted |
| Session history | Identity -> events in last 10 sequence numbers | Bounded per known role |
| Review alert | Event ID -> identity, model index | Last 200 |

All records are ephemeral; no DB, immutable hashes, evidence chain of custody or audit certification. No credentials or real account data are stored.

## 6. Model card and dataset

Role-specific synthetic normal training sets contain 64 observations each. Seeded generator draws request count in ranges 1–4 (trader) or 5–8 (service), rejection fraction 0–0.18. Thirty-two isolation trees sample 32 rows without replacement, use random nonconstant feature splits and depth cap 5. Mean adjusted path length produces score 100 * 2^(-E[h]/c(32)). Features are count and rejection fraction over the current plus prior nine global request-sequence positions; identity is not a feature. This is an educational model; threshold 70 is illustrative, not a calibrated probability. The event is scored after the decision; no future events or labels enter its feature calculation. No claim of representative trading distributions, held-out recall/FPR, SHAP or supervised model. Test suite checks deterministic output and score bounds. Real performance targets and calibration require independently designed evaluation.

## 7. STRIDE threat model

| Threat | Asset / boundary | Preventive / detective control | Residual risk and validation |
|---|---|---|---|
| Spoofing | Identity lookup | Unknown/expired fixture rejected | Real token verification missing; fixture tests |
| Tampering | Order payload | Integer schema, fingerprint, price collar | No signed transport; mismatch test |
| Repudiation | Decision journal | Correlation ID, reasons, trace | Ephemeral logs, no durable audit |
| Disclosure | Resource ownership | Role/account/object checks, narrow response | No production isolation; cross-account tests |
| Denial of service | Gateway and queue | Body cap, event-window limit, bounded queue | No network load defense or HA |
| Elevation | Admin path, order permission | Deny unknown routes and read-only trading | No actual IAM admin service; deny tests |

## 8. Requirement traceability and acceptance

Sources: supplied TradeShield master specification §§3–36 (no formal revision date stated); supplied Project Architecture, Live Execution & Visual Intelligence §§1–16. All unspecified design choices are MVP decisions, not user-provided facts.

| Requirement | Source | File | Priority | Validation / scope |
|---|---|---|---|---|
| R01 Separate sync/async lanes | §§4–5 | engine.mjs | Critical | Decision before inference, ML-outage test |
| R02 Local simulated endpoints | §§9–11 | server.mjs | High | HTTP smoke; accepted/cancelled lifecycle only |
| R03 Role and ownership | §§12–14 | engine.mjs | Critical | Fixture token, role and object denial tests; OIDC not implemented |
| R04 Idempotency | §15 | engine.mjs | Critical | Replay, mismatch, reservation tests |
| R05 Integer risk | §§16–17 | engine.mjs, index.html | Critical | Reference arithmetic, limit tests |
| R06 Behaviour model | §§18–21 | engine.mjs | High | Seeded isolation forest, deterministic scoring; no real response actions |
| R07 Defensive cases | §22 | tests/engine.test.mjs | High | 15 scenario tests, including duplicate setup |
| R08 Journal and metrics | §§23–27 | index.html | High | Actual counts, bounded queue, latency sample, no audit durability |
| R09 Visual system views | Visual §§5–12 | architecture.svg, index.html | High | Static SVG, interactive trace, state and role views |
| R10 QA and publication | §§32–36 | CI, README | High | Node checks and HTTP smoke; browser review separate |

## 9. Operation, deployment, failure recovery

Node 22+; no third-party runtime dependency. Run from root: node server.mjs; then http://127.0.0.1:8787. Stop with Ctrl-C. Browser-only Pages hosts the same core module and local UI, not REST. CI checks JS syntax, unit tests and local HTTP smoke. Check actual run status before calling a build successful.

Troubleshooting: if address in use, stop existing local lab; if module loads fail, use a local HTTP server rather than file://; if a normal order is denied after previous accepted orders, cancel or reset; if model is unavailable, inspect identity/fixture; if telemetry drops, reduce input rate. Reset clears all state.

## 10. Production gaps and official references

Not implemented: real TLS/Keycloak/OAuth, cryptographic replay protection, transactional multi-process persistence, durable forensic evidence, full order fills, event-stream integrations, supervised ML and SHAP, validated recall/FPR and load targets, Prometheus/OpenTelemetry, Compose stack and full advanced dashboards. No regulatory compliance certification or HFT latency claim. The user's specification explicitly permits a smaller functional MVP; this design adopts one shared JS engine for transparency rather than the suggested multi-service stack.

Reference: [OWASP API Security](https://owasp.org/projects/api-security-project/), [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html), [RFC 8705](https://www.rfc-editor.org/rfc/rfc8705.html), [RFC 9449](https://www.rfc-editor.org/rfc/rfc9449.html), [SEC market access guidance](https://www.sec.gov/rules-regulations/staff-guidance/trading-markets-frequently-asked-questions/divisionsmarketregfaq-0). These guide a future production design; they do not certify this lab.

## 11. Demonstration storyboard

Open dashboard; process normal order; inspect 70% exposure; replay duplicate; choose cross-account denial and inspect skipped stages; select risk unavailable and ML unavailable separately; cancel the accepted order; inspect event log and review score. Show that financial and authorization controls cannot be overridden by model inference.

Portfolio summary: Built a synthetic trading API security lab with role/account authorization, idempotent reservations, fixed-point risk controls, seeded role-specific isolation forests, trace-driven visualization and automated tests. Do not claim production deployment or real-market performance.

## 12. Maintenance and independent synthetic evaluation

The local HTTP boundary enforces the loopback Host allowlist, checks Origin, rejects absolute-form targets, caps raw bytes and rejects malformed UTF-8. Its visual explorer and atlas are served from an explicit allowlist. The feature-level evaluation script uses the actual exported role-specific model, two independent seeds and a fixed threshold of 70; it reports confusion counts, precision, recall, FPR and F1. The separate benchmark measures only in-process gateway handling of mixed synthetic requests, excludes initialization, networking and ML queue drain, and includes latency percentiles and host metadata. Run node benchmarks/evaluate.mjs. CI tests metrics reconciliation, reproducibility and HTTP security boundaries and uploads the JSON report. These are not representative held-out real-session accuracy or production load tests. Weekly CI does not replace dependency review or independent security validation.


## v2 operating point

The historical threshold of 70 is retained solely as an evaluation baseline (zero recall on 200 historical positive windows). The current policy is selected using separate validation windows and compared on frozen fresh test seeds. No production or representative real-session accuracy claim; see the current CI JSON for measured results.
