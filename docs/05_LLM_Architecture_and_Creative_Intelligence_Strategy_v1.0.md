# Manga Studio — LLM Architecture & Creative Intelligence Strategy

Version 1.0 | 23 December 2026 | PROPOSED for founder approval

Companion to 00_Master_Product_Vision_v2.2.md and 04_Image_Generation_Architecture_and_Testing_v2.2.md. This is a decision and implementation brief for the private MVP, not authorization for paid calls, data transmission, deployment or model training.

## Objective

Deliver one unified Creative Partner for original full-colour, webtoon-inspired serial storytelling at sustainable total production cost. Distinguish creative knowledge, project canon, model behaviour and model weights. Preserve creator authority. The medium name remains undecided.

## Evidence and recommendations

The uploaded Manga Studio LLM Research and Cost Report.md is useful research (dated 22–23 December 2026); it references v2.1 foundations rather than v2.2. This strategy reconciles its recommendations with the actual v0.2.1 source archive. No specialist model has been demonstrated to cover the entire creator workflow. No candidate has been benchmarked on Manga Studio tasks.

Official published prices checked 23 December 2026, USD per million tokens, standard short-context pricing:

| Candidate | Input | Output | Role in evaluation |
|---|---:|---:|---|
| GPT-6 Luna | 0.10 | 0.50 | Primary low-cost baseline |
| GLM-5.3-Flash via Together | 0.15 | 0.50 | Primary low-cost challenger |
| GPT-6.1 Terra | 1.00 | 5.00 | Intermediate reference if needed |
| GPT-6.2 Sol | 2.00 | 10.00 | Higher-capability reference |

GLM-5.3-Flash's model card states MIT licence and 320B total/18B activated parameters; Together advertises text/image input, 1M context, serverless availability and the above prices. This does not establish account availability, schema compliance, commercial terms, or creative quality. Verify the actual endpoint and deployment mode before integration; the report's benchmark scores are directional and were not independently reproduced. Do not assume it can run on ordinary consumer hardware.

Sources: https://developers.openai.com/api/docs/pricing ; https://developers.openai.com/api/docs/models/gpt-6-luna ; https://www.together.ai/models/glm-5-3-flash ; https://huggingface.co/zai-org/GLM-5.3-Flash . Check again before live calls. Provider privacy/retention, licensing and fine-tuning eligibility require separate review.

## Architecture: reuse the existing MVP

The uploaded v0.2.1 build uses Next.js/TypeScript, local SQLite (node:sqlite), append-only database migrations, cards, card_versions, links, assets, refs, chapters, messages and image jobs. The existing Partner interface in src/server/partner.ts returns text and structured proposals; the offline helper is rule-based. Image adapters and spend reservations already exist.

- Keep SQLite for the private MVP. No PostgreSQL migration, vector database, knowledge graph service, external embedding service or separate experimental application is required. Use IDs, selected entities, approved linked cards, keyword search (FTS if supported/necessary), scene summaries and bounded recent messages. Test retrieval omissions before adding complexity.
- Extend the Partner interface with a pluggable server-side text provider adapter. Preserve the offline helper. Initially implement the minimum integrations needed to compare Luna and GLM; optionally use Sol as a small quality reference. Confirm account eligibility and actual endpoint support for JSON outputs, reasoning budgets and usage metadata.
- Keep creative instruction modules versioned, separate from provider adapters. GPT/founder own creative guidance and evaluation; Claude owns implementation and UI/UX. No mandatory roughs-first, fixed panel templates or forced number of questions.
- Model input: current request; explicit selection; relevant approved canon and artist references authorized for transmission; status-labelled draft ideas; bounded conversation context; task-relevant instruction module; current chapter/scene and protagonist knowledge where relevant. Do not send all cards or assets blindly. Explicitly distinguish hidden world facts from protagonist knowledge and approved canon from suggestions. Exclude private references unless authorized.
- Model output: conversational response plus validated optional proposals compatible with existing types; no arbitrary database commands, direct mutation or silently approved changes. Server assigns trusted IDs; validate project scope, references, enums, sizes and fields. Creator accepts, modifies or rejects. Ordinary editing and layout remain deterministic software.
- Support one practical generation/creative action at a time, transparent provider and usage metadata in internal diagnostics. Static model configuration first; advanced routing only when measured benefit warrants it. No silent model/provider switching or hidden automatic premium escalation.
- Keep prompt evaluation separate from paid generation and end-to-end testing within the private MVP. No designated story or external experimental series.

## Economics: correction to research recommendation

Report workload (illustrative): 50% light 2k input/0.5k output, 40% standard 8k/1.5k, 10% heavy 25k/3k; 2,000 requests per creator/month, 1.3x usage for retries, 1.05x evaluation overhead. Under these assumptions, USD costs are:
| Mix | Text cost/month |
|---|---:|
| Luna only | 3.40 |
| GLM only | 4.31 |
| 99% Luna / 1% Sol | 4.04 |
| 95% Luna / 5% Sol | 6.63 |
| 85% Luna / 15% Sol | 13.09 |
| Sol only | 67.98 |

Formula: sum over task profiles of request share × (input tokens × input price + output tokens × output price)/1e6 × 2000 × 1.3 × 1.05. Mix assumes the same workload for both models; real escalation tasks may be more costly. No caching, additional reasoning beyond output assumptions, storage, hosting or image costs included.

The report's suggested 85/15 mix exceeds the provisional $8–10 total AI budget even if expressed in USD. Currency of the subscription and AI budget is unconfirmed. Do not treat the full $9 allowance as a text-only budget or promise any usage entitlement. The report's fleet and request profiles are hypotheses, not measured use.

Prefer an economy-first candidate if quality meets the benchmark. Model switching and token caps must reflect cost per accepted creative task and accepted illustration, including image retries; cheaper text alone does not ensure cheaper production. Use one call where practical; combine compatible creative planning tasks; no LLM for ordinary layout, saving or database retrieval. Keep retrieved context limited, monitor actual tokens (including reasoning), and use provider caching only when measured net savings after cache writes are positive. Measure distribution of cost/accepted outcome, not simply averages.

## Spending and privacy gates

- Preserve mock/offline default and loopback-only private MVP. Server-side API keys; never in browser, source control, logs or exported data.
- Extend current integer micro-USD cost accounting and reservation mechanism to combined text + image budget, with per-request, daily/monthly/trial caps, preflight cost ceilings including maximum billable output/reasoning, durable holds and explicit permission before live calls. Unpriced requests blocked. Idempotent requests and bounded visible retries; each retry separately budgeted. Uncertain outcomes hold funds until reconciled; abort is not proof of no charge. Block further calls after overspend pending review.
- Recheck authorization when dispatching queued jobs; never send material with revoked permission. Provider consent covers text and images; verify retention/training policy and location per endpoint. Avoid logging sensitive content by default; consent separately for evaluation retention and future training. No default upload of creator content into training datasets.
- Log provider/model version, task, context IDs/versions, prompt version, latency, tokens, cache usage, estimated/actual costs, failures and acceptance/rejection. Distinguish creator message vs model call vs image call. Export diagnostics without secrets or unauthorized content.

## Creative evaluation plan (proposed)

Start with 20 small original benchmark cases inside the MVP (4 each of collaborative story development, canon/continuity, visual direction, webtoon sequencing and revision/structured proposals). These are cases, not a predetermined series. Include vague ideas, contradictory draft vs canon, protagonist-limited reveals, quiet dialogue, implied movement, visual rhythm, region edits, irrelevant context and schema edge cases. Prompt/instruction version, relevant project context, output constraints and evaluation rubric fixed across comparable models. Keep separate unseen cases for final validation; do not optimise on the entire test set.

First compare Luna and GLM with one run each; repeat selected uncertain cases (e.g. three runs) and compare with Sol on a subset if needed. No paid test until founder approves provider, budget and inputs. Record all attempts; blind/randomize comparison where practical. Proposed 1–5 human ratings: creative quality, context/canon fidelity, visual usefulness, sequence clarity/pacing, intent/agency. Schema validity, project isolation, no unapproved mutations, authorization and spending are hard gates. Include cost/accepted result, first-pass acceptance, user effort, retry count and latency. Calibrate rubric before setting numeric pass thresholds. No rankings or effectiveness claims until tested.

Select cheapest candidate that consistently meets creative and technical approval gates. If neither does, test Terra or Sol and investigate whether specific failures are due to missing knowledge, model limitations or instructions. Expand only after evidence. Evaluate text-driven image quality on a small matched downstream trial separately; no assumption that benchmark prose scores predict image success.

## Future specialisation

Maintain founder-reviewed original instruction examples, creative techniques, critique and acceptance data with explicit rights and training consent. Preserve approved canon separately from instruction data. Fine-tuning/LoRA on a suitable licence-checked open-weight base is a future hypothesis only when an evaluated gap cannot be fixed with instructions/context and enough representative examples exist. Do not promise training on GLM or a particular provider. Check terms before synthetic data/distillation and prevent unauthorized use of third-party works or creator material. No training in current milestone.

## Claude implementation brief

1. Preserve v0.2.1 app, local database and current UX. Back up runtime; reuse migrations and Partner proposal protocol.
2. Add configurable text adapters and mocks; server-side context builder with selected approved links and token budgets; versioned instruction files; strict proposal validation.
3. Extend budget reservations, limits, usage display, error handling, provider permissions and tests to text. Offline remains default. Confirm exact prices, account credentials/endpoint functionality and privacy before any paid calls.
4. Build lightweight internal comparison capability in existing MVP. GPT/founder supply original benchmark cases and creative production modules; Claude implements logging and evaluation plumbing.
5. Run approved bounded comparison, report cost, schema validity, context quality, creative acceptance and limitations. Then select primary text model; only add escalation on evidence.
6. Connect the selected image provider separately under existing safeguards. Validate creator journey Story Map → Workshop → reader, with actual approved output rather than placeholders. Do not permanently hardcode an artistic workflow.

## Decision status

Approved context: Claude engineering, GPT/founder creative production, webtoon-inspired vertical scroll, private MVP as test environment. Proposed: economy-first selection, two-model comparison, context builder, internal evaluation design and cost profiles. Deferred: training, self-hosting, complex routing and database migrations. Unvalidated: all model quality claims, current account access, downstream cost and commercial viability.

No application or repository changes, paid calls or training have been performed in preparing this strategy. Review and approve before Claude implements live functionality.
