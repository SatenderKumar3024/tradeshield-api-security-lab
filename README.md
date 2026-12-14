# TradeShield
### AI Trading API Security & Financial Risk Intelligence

**SecureQuant Lab · Project 02 · Executable synthetic laboratory**

[![TradeShield CI](https://github.com/SatenderKumar3024/tradeshield-api-security-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/SatenderKumar3024/tradeshield-api-security-lab/actions/workflows/ci.yml)

> No real credentials, live market data, financial transactions, broker connections or external security scanning. This is a defensive portfolio laboratory, not production security infrastructure.

## Interactive Security Operations Centre

[![Open interactive TradeShield laboratory](docs/architecture.svg)](https://satenderkumar3024.github.io/tradeshield-api-security-lab/)

**[Launch the browser simulation](https://satenderkumar3024.github.io/tradeshield-api-security-lab/)** · [Architecture and threat model](docs/architecture.md) · [Source dashboard](docs/index.html) · [Automated tests](tests/engine.test.mjs)

The diagram links to the intended GitHub Pages site; use the local quickstart below if Pages is not available. The live-like dashboard updates from actual local simulation state, never a market feed. Process a normal order, duplicate, cross-account access, invalid credentials, risk violation or unavailable model. Follow the ten recorded control stages and inspect the independent anomaly score.

## How a request works

| Step | Security stage | Result |
|---|---|---|
| 1–2 | Receive and transport fixture | Unique correlation identifier; no TLS assertion |
| 3 | Identity verification | Synthetic token maps to trusted identity |
| 4 | Account and resource authorization | Verify role, account and object ownership |
| 5 | Schema and rate control | Validate integer values and bounded event-window rate |
| 6 | Idempotency | Reuse same-key original result; reject incompatible payload |
| 7 | Financial risk | Quantity, notional, price collar, gross exposure and fail-closed fixtures |
| 8–9 | Simulated exchange and reconciliation | Reserve accepted order or release on cancellation |
| 10 | Telemetry | Record decision; bounded queue |
| Independent | Behavioural analytics | Seeded isolation forest score and review recommendation only |

A mandatory denial skips later execution stages. Telemetry is still recorded. AI never grants permissions and never overrides risk. The model and gateway share one event loop in this lab; the model is dequeued after the decision.

## Worked financial example

Fictional contract: 2 contracts, USD 2,500/oz, multiplier 10 oz. Integer cents internally.

- Order notional = quantity × price × multiplier = USD 50,000.
- Projected exposure = existing USD 20,000 + outstanding USD 0 + order USD 50,000 = USD 70,000.
- Account cap USD 100,000; remaining capacity USD 30,000; utilization 70%.

This is a gross increasing-notional reservation model, not margin or maximum loss. The first normal order passes; a second new order may exceed the cap. Duplicate keys do not reserve twice. A valid cancellation releases the reservation.

## Feature and evidence matrix

| Capability | State |
|---|---|
| Browser-local animated request dashboard | Implemented; actual gateway traces |
| Local REST order creation/read/cancel, account/position summary and health | Implemented; fictional bearer fixtures |
| Role, account and object-level authorization | Implemented |
| Integer risk, idempotency, event-window rate control | Implemented |
| Seeded 32-tree isolation forest per trading role | Implemented; synthetic educational model |
| Incident review recommendations and event journal | Implemented; bounded ephemeral records |
| 15 defensive scenarios and 21 engine regression cases | Implemented |
| Production Keycloak, OAuth/OIDC, TLS and sender-constrained tokens | Not implemented |
| Durable transactional storage, real fills, audit integrity and recovery | Not implemented |
| Independent seeded feature-level precision/recall and engine latency report | Implemented; synthetic evaluation only |
| Supervised ML, representative real-session validation, SHAP, production benchmarks | Not implemented |
| Live brokerage or exchange integration | Explicitly excluded |

## Quickstart

Requires Node.js 22 or later. No third-party runtime packages.

~~~bash
git clone https://github.com/SatenderKumar3024/tradeshield-api-security-lab.git
cd tradeshield-api-security-lab
node --test tests/engine.test.mjs tests/evaluation.test.mjs
node benchmarks/evaluate.mjs
node server.mjs
~~~

Open http://127.0.0.1:8787 in your browser. The server binds to loopback only. Browser state and REST server state are independent local instances of the same engine. Stop with Ctrl-C. Reload or reset clears the browser state; restarting the server clears server state.

### Local synthetic request

~~~bash
curl http://127.0.0.1:8787/health
curl -X POST http://127.0.0.1:8787/orders \
  -H 'Authorization: Bearer demo-human' \
  -H 'Idempotency-Key: demo-order-1' \
  -H 'Content-Type: application/json' \
  -d '{"account":"A","instrument":"GOLD-DEMO","quantity":2,"price":250000}'
~~~

All credentials above are intentionally fictional test labels. Price is integer USD cents per ounce. Use only the local lab. Authenticated read/cancel requests include the account query parameter; the returned order ID identifies the resource.

## Repository map

~~~text
tradeshield-api-security-lab/
  README.md
  server.mjs
  docs/
    index.html
    engine.mjs
    architecture.svg
    architecture.md
  tests/
    engine.test.mjs
  .github/workflows/
    ci.yml
~~~

The [engine](docs/engine.mjs) is the single implementation of gateway and risk logic. The [dashboard](docs/index.html) replays its actual traces. The [architecture guide](docs/architecture.md) contains component responsibilities, context/trust boundaries, lifecycle, editable sequence, STRIDE, model card, traceability, operational limits and demonstration storyboard.

## Testing and operational boundaries

[CI workflow](.github/workflows/ci.yml) checks Node 22 and 24, syntax, 21 engine cases and a loopback HTTP smoke suite. [See actual Actions runs](https://github.com/SatenderKumar3024/tradeshield-api-security-lab/actions). No production performance, availability, regulatory compliance or calibrated model-performance claims. Measured local p99 in the browser is based on the latest 200 engine events, not network or exchange latency.

The design follows defensive concepts from OWASP API Security and IETF OAuth security guidance; see the architecture guide for references. No license was selected; public visibility does not grant an unspecified license. Contributions should use small reviewed changes, synthetic fixtures and regression tests. Never add real credentials or private records.

**Portfolio purpose:** demonstrate how deterministic cybersecurity controls and behavioural machine learning cooperate without granting AI trading authority.

## Automated maintenance and evaluation

The loopback REST server validates Host and Origin, rejects non-origin-form request targets and malformed UTF-8, and serves the visual explorer and atlas locally. CI includes negative Host/Origin checks, a reproducible independent seeded feature-level model test, and measured in-process latency; the JSON report is uploaded as a workflow artifact. CI runs on push, PR, manual dispatch and weekly on the default branch when GitHub scheduling is enabled. Evaluation uses synthetic feature vectors with overlap, not actual labelled financial sessions; it does not tune the threshold on test data. No production authentication, durable transactional storage or external connectivity is added by these changes.

## Final audit correction — behavioural review v2

The prior threshold-70 model missed all 200 positive windows across 4,000 historical synthetic observations. This finding is not erased. The revised runtime combines a role-specific forest with a deterministic denial-fraction rule; validation seeds 20261201/02 select thresholds within a 1% validation FPR budget, then frozen test seeds 20261215/16 compare legacy, rule-only and candidate policies. Run `node benchmarks/evaluate.mjs`; CI publishes actual confusion counts, recall, FPR, incremental recall and whether the 85% recall / 2% FPR research target is met. Test outcomes are not used to select thresholds. An unmet target remains a negative research result. The mandatory gateway never depends on a model review.

Configuration: loopback port 8787; only fictional fixture credentials. No production secrets or external exchange. See the latest visual QA artifact for current screenshots.

Roadmap: validation on realistic authorized session data, durable reservations, OIDC/mTLS, and independently reviewed security controls.

### Measured v2 results (fresh frozen test, run 49232095435)

| Role / seed | Legacy recall | Rule-only recall | Candidate recall | Candidate FPR |
|---|---:|---:|---:|---:|
| Trader / 20261215 | 0% | 78% | 78% | 0% |
| Trader / 20261216 | 0% | 80% | 80% | 0% |
| Service / 20261215 | 0% | 80% | 80% | 0% |
| Service / 20261216 | 0% | 84% | 84% | 0% |

Aggregate: 161/200 positives detected, 0/3,800 negatives flagged; 80.5% recall, 0% observed FPR. The rules alone equal the selected policy on this test, so no incremental ML value is established. All four partitions miss the 85% recall research target. Keep rule-based review as the demonstrated baseline; the forest is experimental. [Measured CI artifact](https://github.com/SatenderKumar3024/tradeshield-api-security-lab/actions/runs/49232095435).
