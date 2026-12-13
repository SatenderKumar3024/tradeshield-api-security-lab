# TradeShield — AI Trading API Security & Financial Risk Intelligence

[Repository README](../README.md) · [Launch enhanced visual explorer](https://satenderkumar3024.github.io/tradeshield-api-security-lab/visual-lab.html) · [Original lab](index.html) · [Architecture source](architecture-atlas.svg)

## Visual architecture and execution review

[![Architecture and decision atlas](architecture-atlas.svg)](architecture-atlas.svg)

The original engine remains the source of truth. The enhanced explorer imports Lab, stages and scenarios directly from engine.mjs. It evaluates a request once and replays its returned trace. Replay time is not gateway execution latency. Browser and localhost API state remain separate. This is a synthetic educational laboratory, not a production trading security gateway.

## Review findings and acceptance

| ID | Finding | New-file remedy | Verification |
|---|---|---|---|
| V01 | Original replay temporarily highlights skipped stages as active | Explorer jumps over skipped execution stages; explicit fail and skipped labels | Browser denial trace |
| V02 | Original cumulative chart lacks visible numeric axes | Count-based decision shares and denial reason bars, explicit denominator | Browser counts |
| V03 | Original architecture combines replay and new orders | Atlas separates new reservation, replay and denial | Source trace and SVG render |
| V04 | Behavioural inference not visually distinct enough | Separate post-decision lane, actual score and correlation ID | Browser event inspection |
| V05 | Duplicate scenario previously creates hidden prerequisite order | Explorer requires a previously accepted human order | Browser precondition |
| V06 | Original "Elevated-risk session" scenario is actually a cross-account fixture | Explorer labels it algorithm cross-account (behavioural observation) | Fixture inspection |
| V07 | No full replay pause, step and history inspection in original | New explorer can pause immediately, step, inspect completed traces and reset | Browser control checks |
| V08 | Exposure feedback can be hard to infer | A/B gross reservation bars and cancel/read scenarios | Arithmetic and browser checks |

## Execution and failure cases

| Case | Actual stage and outcome | Impact |
|---|---|---|
| Normal human | identity, ownership, schema, idempotency, risk, reservation | 201, account A USD 70,000 |
| Cross-account | authorization failure | 403, later execution skipped, exposure unchanged |
| Duplicate (after accepted human) | same identity/path/key and payload | 200, original outcome, no second reservation |
| New order at exhausted capacity | deterministic risk | 422, no additional reservation |
| Cancel open A reservation | authorization, schema, exchange, reconcile | 200, exposure restored to USD 20,000 |
| Risk unavailable | new-order risk gate | 503, no new reservation |
| ML unavailable | analysis after gateway outcome | model unavailable; cannot change gateway outcome |

Mixed stream cycles through fixed synthetic scenarios, substituting a read if its duplicate/cancellation prerequisite is absent. All displayed request counts come from actual Lab.handle calls. Model scores are actual Lab.analyzeNext results; the review threshold is illustrative and not calibrated. The explorer retains up to 200 correlated results, aligned with the engine's event window. Existing exposure is fixed at USD 20,000 in each synthetic account, with open reservations added. The 100,000 USD normal cap is used as the exposure-chart scale; the low-limit scenario locally applies its stricter fixture.

## Source relationships

| File | Responsibility |
|---|---|
| [engine.mjs](engine.mjs) | Deterministic security and risk decisions, reservations, telemetry and model inference |
| [visual-lab.html](visual-lab.html) | New trace replay, mixed stream, counts, risk and evidence display |
| [architecture-atlas.svg](architecture-atlas.svg) | Editable vector architecture, branches and feedback |
| [index.html](index.html) | Original dashboard, preserved |
| [server.mjs](../server.mjs) | Loopback-only simulated HTTP interface, separate state |
| [visual-qa.mjs](../tests/visual-qa.mjs) | Browser checks and screenshot capture |
| [visual-qa.yml](../.github/workflows/visual-qa.yml) | Automated local browser verification |

## Verification and release boundary

The new page is served by GitHub Pages from docs. For local verification, serve docs with a loopback static HTTP server. The existing server.mjs allowlist serves the original dashboard only; it is unchanged. The dedicated browser workflow installs a pinned Playwright development dependency and checks the new page with Chromium. Screenshots are workflow artifacts, not synthetic market evidence.

Remaining production gaps: real TLS and OAuth/OIDC/Keycloak; durable and transactional order/audit storage; actual exchange fills; separated analytics worker; calibrated evaluation, drift monitoring and supervised model; complete SIEM, service metrics and independent security/load review. The existing fixture rate limit counts request sequence positions, not seconds. Synthetic credentials are not production authentication. No live trading, external scanning, regulatory certification or performance guarantee.

## Proposed README navigation (requires owner approval)

Add the enhanced explorer link and atlas thumbnail directly under the current Interactive Security Operations Centre heading. Preserve the original launch link and all existing README content. No existing file is changed by this review.
