# Manga Studio — Image Generation Architecture & Testing Strategy

**Version:** 2.2 | **Date:** 22 December 2026 | **Status:** Founder-endorsed architectural direction; technical hypotheses EXPLORING; implementation and spending require explicit approval.

Companion to `00_Master_Product_Vision_v2.2.md`. This is a technical strategy and experiment specification, not evidence that the proposed engine works. Provider prices, model availability, capabilities and licensing must be verified against current official documentation before use. No live calls have been made for this document.

## 1. Objective

Build an intelligent visual production engine that transforms creative intention into original, coherent full-colour serial illustrations at sustainable cost. The engine must balance artistic quality, visual storytelling, consistency, controllability, editing fidelity, speed and cost. Optimizing price per image alone is insufficient.

**Core principle: Generate only what needs generating; preserve what has already been approved.**

The user sees one Studio and one AI Creative Partner. The underlying system may use different models and ordinary software, but its complexity should not become a burden on the creator. No single provider, mandatory roughs-first pipeline or universal sequence/illustration generation method is selected yet.

## 2. Production challenges and hypotheses

Image generation must support expressive poses, cinematic composition and intentional visual storytelling rather than defaulting to static or generic staging. Character sheets, exaggerated gesture roughs, distinct staging alternatives (such as Power, Impact, Swing and Scale), region selection and structural guidance are candidate mechanisms to evaluate. Test whether finished artwork preserves the approved pose, camera, composition and artistic identity. No provider is presumed superior.

Open challenges: extreme perspectives, anatomy and motion, multiple-character interaction, emotional nuance, style fidelity, identity continuity across a series, scroll pacing, reliable region editing and the cost of retries. Do not assume that character consistency has been solved or that a lower-quality setting will preserve artistic usefulness. The built-in ChatGPT image experience is a useful exploratory reference, but does not establish API equivalence or expose proprietary model internals.

## 3. Four-layer production architecture

| Layer | Responsibility | Typical mechanisms |
|---|---|---|
| 1. Creative intelligence | Interpret scene, intent, project canon, emotion, camera, pacing and constraints | Language model; retrieval of approved project knowledge; structured shot plan |
| 2. Visual construction | Resolve inexpensive or deterministic visual decisions | Panel geometry, composition overlays, reusable visual examples, optional 3D camera/pose references |
| 3. Generative exploration | Explore unresolved or important visual choices | Gesture thumbnails, rough sequences, alternatives, sketch refinement using tested economical models/settings |
| 4. Artistic production | Produce or revise approved artwork | Tested higher-quality generation, image-to-image, structural conditioning, inpainting and compositing |

These layers are optional capabilities, not mandatory steps. A straightforward request may go from intent directly to final generation. An artist's own sketch may replace generative exploration. A lettering correction should not invoke an image model.

### Proposed request flow

```mermaid
flowchart TD
    A[Creator request] --> B[Interpret intent and retrieve relevant project context]
    B --> C{Deterministic task?}
    C -->|Yes| D[Edit document or graphics directly]
    C -->|No| E{Meaningful uncertainty?}
    E -->|Yes| F[Offer visual cards or roughs]
    F --> G[Creator selects or refines]
    E -->|No| H[Plan authorized generation]
    G --> H
    H --> I[Estimate cost and check permission]
    I --> J[Route to validated model or control method]
    J --> K[Review and compare result]
    D --> K
    K --> L{Creator approves?}
    L -->|Yes| M[Save version and update approved project state]
    L -->|No| N[Preserve original and plan selective revision]
    N --> B
```

Budget rejection, missing rights, unsupported features and provider failures must stop or return to the creator; they must not trigger unbounded retries. Automatic review may flag likely defects, but cannot substitute for creator approval.

## 4. Visual intelligence and shot planning

A language model should translate intent into a structured visual brief, not merely elaborate the user's prompt. Record story purpose, characters and versions, environment, time, action, emotional beat, framing, camera height/angle, foreground/background placement, line of action, silhouette, focus, depth, lighting, effects, style references, sequence layout and protected elements. Include uncertainty and any decision requiring creator input. Only pass task-relevant information to the image provider.

Maintain an original, editable visual grammar guide covering vertical-scroll narrative flow, composition, camera, perspective, foreshortening, movement, speed lines, gesture, anatomy, expressive exaggeration, negative space, tonal contrast and sequential storytelling. This is a guide to the director, not a claim that the image model will obey every rule. Avoid copying reference books or unauthorized artwork.

Visual Decision Cards should communicate choices in terms of storytelling impact. For a punch: Power (foreground exaggeration), Impact (collision and reaction), Movement (body mechanics and arc), Scale (relationship to surroundings). Use reusable original/licensed explanatory images when possible; generate new roughs only for project-specific needs. Avoid superficial variants that differ only in zoom.

## 5. Adaptive production methods

| Method | Use when | Main uncertainty |
|---|---|---|
| Direct generation | Intent is clear, references established, low ambiguity | Prompt adherence and composition |
| Roughs-first, same model | Staging is ambiguous or artistic decisions matter | Preservation of rough in final |
| Roughs-first, cross-model | Cheaper roughs are usable and compatible with a stronger renderer | Style and geometry drift |
| Artist-sketch input | Creator supplies original structure or artwork | Selective finishing without loss of identity |
| Structural guidance | Exact pose, depth, line art or perspective is important | Compatibility and naturalness |
| Multi-illustration segment generation | Composition across panels is important and provider handles layout | Resolution, panel accuracy and local edits |
| Panel generation | Precise content, resolution or independence matters | Cost and visual continuity between panels |
| Localized edit | A specific component is wrong or needs refinement | Seam quality, context preservation, actual edit cost |

Default to the simplest validated approach that meets the creator's quality and control requirements. More alternatives are not always better. Explore one or two roughs for meaningful ambiguity; four alternatives may be useful for specific tests, not an established universal default. Allow explicit escalation and preview spending before expensive work.

## 6. Selective generation and editable sequences

The sequence is a structured vertical-scroll document assembled by Studio rather than a flattened image. Layout is flexible; optional composition guides are independent of rendering and must not impose rigid templates.

Proposed document state: scroll width, segment height and format; panel IDs, shapes, reading order, transforms and clipping; artwork references and versions; optional masks; text and speech bubble objects; effects; approval state; provenance; export settings. Preserve original images. A multi-illustration image can be displayed within the sequence document and may later be edited or split into panels where appropriate, but splitting overlapping art is not guaranteed to be lossless.

Support multi-illustration segment, individual illustration, region and component scopes. For a region edit, send appropriate context and mask to a compatible provider, compare results, and composite the accepted region onto the original where possible. Software can preserve pixels outside a defined compositing mask, but cannot guarantee continuity inside the mask or at its boundary. Soft-edge blending may alter a deliberately defined transition area. Track it explicitly. Preserve unrelated layers and text. Never claim that a mask makes provider billing proportional to the selected area; test actual pricing.

Conventional software should handle panel borders, layout geometry, typography, editable speech bubbles, chapter markers, basic tones, simple speed lines, guides, transformations and export. AI may suggest layout or effects, but deterministic rendering does not need image API calls. Advanced artistic effects and integrated artwork can still require generative or manual production.

## 7. Optional structural control

Investigate compatible ControlNet-style conditioning, pose maps (e.g., OpenPose-style keypoints), depth, edge/line-art maps and sketch conditioning. These may improve adherence to specified structure, but effectiveness depends on model, checkpoint, conditioning strength and input quality. Not every commercial API supports these mechanisms. Keep structural controls optional and compare against conversational image editing.

Optional 3D posing/camera previews could allow camera rotation, character placement and basic anatomy adjustment without repeated image API calls. They still involve software development, assets, compute and licensing costs. Rigid 3D forms can make manga gestures look unnatural; allow expressive deviations. Initially use simple existing authorized reference images or manually prepared controls, not a full bespoke 3D editor. Defer building advanced posing tools until experiments demonstrate value.

## 8. Model strategy and routing

Do not build a foundation model. Start with third-party APIs, isolate providers behind swappable adapters and select one primary model based on benchmarks. Add one economy or precision model only if measured quality/cost gains justify complexity.

Candidate families for evaluation (not a verified current model inventory):

- OpenAI GPT Image: reference-based generation/editing and complex instructions; premium-quality candidate.
- Black Forest Labs FLUX: economical draft and final-image candidates; evaluate available editing/conditioning endpoints.
- Google Gemini image generation: alternative generation and editing candidate.
- Compatible Stable Diffusion/open-weight pipelines with ControlNet-style conditioning: precise structural control candidate.
- Manga/anime-oriented checkpoints, including Illustrious-family options: artistic quality candidates, subject to model and checkpoint license, rights and hosting review.
- LoRA or other lightweight adaptation: later artist-authorized style/character customization experiment, not an MVP dependency.

For each actual model/endpoint, record provider, exact version, date, resolution/aspect support, inputs, masks, reference limits, pricing formula, retention/training policy, commercial license, moderation, latency and rate limits. Official starting points: https://platform.openai.com/docs/ and https://openai.com/api/pricing/ ; https://bfl.ai/pricing ; https://ai.google.dev/gemini-api/docs/pricing ; https://huggingface.co/docs/diffusers/ . These are reference starting points, not verification of specific capabilities or current prices.

### Adapter contract — PROPOSED

Common inputs: job ID, task/scope, prompt/shot plan, authorized references, optional mask/control data, output dimensions, quality setting, maximum authorized cost, creator/project IDs and immutable input version IDs. Common output: asset ID, provider/model version, configuration, usage/cost estimate or actual usage, duration, error status and available provenance. Do not pretend all providers expose identical parameters or deterministic seeds. Advertise capabilities and fail clearly when unsupported. Keep provider secrets server-side.

Start routing with explicit rules: no model for deterministic operations; validated primary for production; economy model only for validated draft tasks; precision/edit endpoint where required and tested. Apply hard quality and rights gates before cost ranking. Keep style consistency a routing constraint. Log decisions, offer creator overrides within supported limits, and require approval for material spending changes. Avoid automatic fallbacks that silently change provider privacy exposure, visual style or cost. Advanced dynamic routing comes later.

## 9. Reference and consistency management

Use versioned original character/style sheets, approved artwork, scene context, relevant story facts and prior panel references. Do not resend the entire project for each request. Retrieve the smallest sufficient set; measure reference-processing costs. Respect character version, costume, location, timeline and art style constraints. Store source IDs and preserve original assets.

Cross-model production can introduce visual drift; test same-model versus cross-model finals with identical authorized references. Prefer a consistent primary renderer for a series where cross-model results are unacceptable. Reuse environmental assets, background elements or templates only where appropriate to the shot; avoid repetitive visual staging. Do not call project memory model training. Optional future training requires distinct consent and license/privacy review.

## 10. MVP Image Generation Laboratory

Build a small internal testing capability within the private MVP, isolated from normal creator workflows, only after approval. It should be reusable for future model comparisons rather than a throwaway pose demo. Start simple: a single test scene, reference upload, method selection, optional rough, final and region edit; no full 3D editor, custom training, production router or comprehensive Studio UI.

### Minimum functions

- Select an approved provider/model and enter a scene or import an authorized original reference; preview actual planned settings and cost ceiling.
- Record a shot plan and generate direct output or rough alternatives; allow selection and refinement by text or a marked region.
- Produce final artwork from chosen inputs, with optional targeted edit when supported.
- Save side-by-side outputs, original input assets, masks, prompt/plan versions, exact model/settings, elapsed time, usage, errors, estimated vs billed costs and manual ratings.
- Show a cumulative spending meter, enforce an explicit cap, and stop on unsupported capabilities or failure. Provide local results export (images plus CSV/JSON manifest) without sending private assets elsewhere.

Keep API keys in local environment configuration or an approved secret manager; never in frontend bundles, committed files, logs or agent environments without permission. Mock mode default. Explicit live-mode authorization and a server-side preflight cost check are required. Reserve estimated maximum charge before starting a request; include in-flight jobs and reconcile actual charges where available. A hard provider/account budget should be configured if supported. Some providers may report costs later, so do not guarantee a perfectly exact cap without evidence. A $5 cap is an illustrative pilot budget, not authorization to spend.

## 11. Experiment design

Use a fixed set of original or licensed non-sensitive characters, original style references and prewritten scene briefs. Do not use private creator artwork or confidential story material without explicit permission. Keep the target dimensions, references, intended composition and evaluation criteria consistent when comparing equivalent methods. Record changes when model capabilities require different inputs. Do not force equal image counts if a method's advantage is fewer attempts; report both controlled first-pass results and actual cost-to-acceptance.

### Stage A — Small feasibility pilot (first experiment)

One original two-character action moment developed within the MVP, one target visual style, one character reference set, one primary model and an economical candidate if available. Compare direct final vs same-model rough-to-final, then one cross-model rough-to-final if affordable. Test a targeted correction and verify preservation of surrounding content. A manually prepared pose/line guide can be added if an eligible endpoint exists. Review before spending on further tests. Aim for an informative pilot, not statistical certainty.

### Stage B — Controlled comparison

| ID | Workflow | Main question |
|---|---|---|
| A | Direct prompt + character/style references -> final | Is rough generation necessary? |
| B | Same-model rough + references -> final | Does roughs-first improve intent and pose? |
| C | Economy rough -> primary final | Does cross-model production save cost without quality loss? |
| D | Pose/depth/line-art conditioning -> final | Does structure improve controllability and naturalness? |
| E | Multi-illustration segment -> selected local edit | Can the hybrid path preserve approved art economically? |
| F | Independently rendered panels -> assembled sequence | How does panel quality/control compare to segment rendering? |
| G | Artist-created sketch -> selective finish | Can artwork be improved without unwanted style or structure changes? |

Suggested scenario set (expand only after pilot): dynamic combat; quiet dialogue with subtle expression; foreshortened action; environmental establishing shot; multi-character interaction; character turnarounds/outfit continuity; artist sketch/background assistance; multi-panel sequential scene; two or three consecutive scroll segments. Prioritize full-colour output; monochrome remains a diagnostic control where useful. Include difficult and ordinary scenes so the engine is not optimized exclusively for combat. For sequence workflows compare the same sequence brief, reading order and export target. For D/G use rights-cleared controls.

Repeat selected tests across multiple independent attempts (proposed minimum three per method/scene once budget permits), record all results including failures, and separate first-pass quality from revisions. Blind/randomize presentation to reviewers where practical. Founder is initial artistic reviewer; later include independent experienced artists and aspiring creators. A small pilot is directional only; report sample size and uncertainty.

### Stage C — End-to-end production test

Create an actual short sequential scene from idea to editable export with an approved original character. Compare segment vs individual illustration vs hybrid under the same acceptance criteria. Log every paid call including failed attempts, planning, character creation, roughs, reference processing, revisions and any upscale/polish. Test export resolution and reading flow on intended devices. Confirm the user can reject changes, undo, preserve prior versions and correct text without regeneration. Assess user effort, not just model latency.

## 12. Evaluation scorecard

Rate each applicable criterion 1–5 (1 unusable, 3 usable with noticeable correction, 5 excellent/intent fulfilled). Establish examples and reviewer calibration before comparing. Calculate weighted score out of 100 as sum(weight × rating/5); if a criterion does not apply, label it N/A and normalize applicable weights, and avoid comparing non-equivalent tasks without explanation.

| Criterion | Weight | Review question |
|---|---:|---|
| Artistic style and visual quality | 20% | Is it original, polished and aligned with intended visual identity? |
| Character consistency | 15% | Are identity, proportions, costume and details preserved? |
| Pose, anatomy and movement | 15% | Is action readable, expressive, dynamic and intentional? |
| Composition and visual storytelling | 15% | Does staging communicate the intended beat and reading order? |
| Creative intention accuracy | 15% | Does output implement requested choices and constraints? |
| Localized editing reliability | 10% | Are intended changes successful and protected regions preserved? |
| Cost per accepted artwork | 5% | Is measured spend within the predeclared budget? |
| Generation speed | 5% | Is the complete interaction acceptably responsive? |

Score cost and speed against thresholds defined before testing, not retrofitted to favour a provider. Report raw costs/latencies separately. For rough-to-final specifically compare pose, framing, silhouettes and character positioning to approved rough. For masked edits check outside-mask pixels against the preserved original, and manually judge seams and context. For sequence quality assess continuity and clarity across panels. Track first-pass acceptance, attempts to acceptance, total time, human effort and rejection reasons. A visually attractive result that contradicts creator intention is not an automatic pass.

### Proposed gates (founder to approve before larger study)

- Rights/privacy eligibility and authorized spending are hard gates.
- No critical story/identity/layout defect in an accepted sequence; founder signs off artistic usability and export quality.
- Suggested initial quality floor: weighted score >=80/100, with no critical artistic criterion below 3/5. Calibrate before using as an acceptance rule; not a measured result.
- For selective edits claiming protected-pixel preservation, verify preservation outside the explicitly defined compositing mask and acceptable seams; otherwise label limitation.
- Commercial viability: meet the approved cost ceiling across a representative workload, not just one best-case sample; track median, upper-percentile and worst-case costs when sample size supports them.
- If no method meets both cost and quality, revise plan, allowances or scope rather than lower quality silently. Do not authorize MVP implementation based only on a good-looking demo.

## 13. Economics and measurement

Founder GOAL: $30/month and $8–10 AI budget. Chapter and sequence allowances require new measurement. Currency of the business target remains to confirm. Use USD for technical provider comparisons and convert explicitly before evaluating the subscription.

Cost per accepted sequence = (all relevant generation, edits, failed/rejected attempts, reasoning and reference charges + allocated reusable asset creation costs) / number of accepted sequences. Record zero accepted sequences as a failed workload with its total spend, not zero cost. Keep standalone exploration and character/style development costs visible. Include all usage to date when estimating monthly spend. Account separately for hosting, payment fees, taxes, support, storage and development. Use actual invoices or provider usage where available; label estimates and price timestamps.

### Illustrative cost scenarios (USD, hypothetical inputs, not current API quotes)

Retained illustrative benchmark: assume a four-illustration workload (a fixed comparison unit, not a production format or chapter entitlement), two roughs per explored composition, economy draft $0.009, premium generation $0.15, economical final/edit $0.06, one revision, and non-image AI costs $0.04 per benchmark unit.

| Scenario | Calculation (image costs) | Image cost/unit | Including illustrative other AI | 40 benchmark units incl. other AI |
|---|---|---:|---:|---:|
| Premium roughs for every panel + premium segment/revision | 8 × .15 + 2 × .15 | $1.500 | $1.540 | $61.60 |
| Economy roughs for every panel + premium segment/revision | 8 × .009 + 2 × .15 | $0.372 | $0.412 | $16.48 |
| Selective hybrid: roughs for one composition + economical final/edit | 2 × .009 + 2 × .06 | $0.138 | $0.178 | $7.12 |
| Direct economical final/edit, no roughs | 2 × .06 | $0.120 | $0.160 | $6.40 |

These scenarios intentionally use different amounts of exploration and assume one accepted benchmark unit after a revision. They do not prove equivalent quality, cost of an actual provider, or savings in practice. A low-cost final may be inadequate; a local edit may cost the same as a full render; failed generations or additional reference costs may erase savings. Compare matched quality and accepted outcomes. A $0.25/unit illustrative ceiling allows $10 for 40 equivalent units only if all relevant AI usage is included and currency matches. This is retained arithmetic, not a new subscription entitlement. Do not price the service from the illustrative table.

## 14. Logging and deliverables

Suggested results schema:

```text
experiment_id, scene_id, workflow_id, attempt_id, parent_attempt_id,
provider, model_version, timestamp, task_scope, reference_asset_ids,
shot_plan_version, prompt_version, mask_or_control_id, settings,
resolution, latency_seconds, input_usage, output_usage,
estimated_cost_usd, billed_cost_usd, billing_status, output_asset_id,
ratings, critical_defects, accepted, rejection_reason, reviewer_id
```

Also track creator time, error/retry reason, approval state, exported sequence version and allocation of shared asset costs. Store configuration and inputs securely; avoid sensitive data or secrets in logs. Keep original and generated assets in a local experiment folder with a manifest. Final experiment report: method and model versions, sample size, side-by-side comparisons, quality scorecards, first-pass acceptance, cost-to-acceptance, limitations, recommendation and explicit next gate. Evidence of unsuccessful tests is valuable and must not be discarded.

## 15. Incremental development roadmap

1. **Experiment preparation:** confirm provider eligibility, safe test assets, scope, currency, spending cap and acceptance rubric. Validate current official pricing and API capabilities.
2. **Initial MVP experiment:** mock then approved live test of direct, rough-to-final and targeted edit. Keep adapters minimal; use existing tools for manually supplied structural guides if applicable.
3. **Comparative experiments:** add one economical candidate, test segment/illustration/hybrid and artist path; evaluate sequential continuity. Decide if structural conditioning is worth integrating.
4. **MVP image engine:** after founder gate, enable one validated primary model and optionally one validated secondary; editable sequences, reference retrieval, version history, selective edits and cost enforcement.
5. **Intelligent production:** adaptive roughs, reusable decision cards, deeper project intelligence, explicit rule-based routing and batch assistance with approval boundaries.
6. **Advanced control:** optional 3D, more precise structural guidance, creator-authorized style adaptation, advanced effects and broader models when justified.
7. **Infrastructure optimization:** evaluate self-hosted/open-weight GPU economics only after demand and utilization are measurable. Include idle time, scaling, maintenance, storage, networking, security and licensing, not just GPU hourly rate.

## 16. Decisions and risks

| Topic | Status / treatment |
|---|---|
| Adaptive hybrid production, selective generation, preserve approved art | Founder-endorsed direction |
| One primary provider plus optional second | PROPOSED starting architecture |
| Roughs-first, multi-illustration segment, individual illustration, structural and cross-model methods | EXPLORING; compare fairly |
| Exact providers and versions, current costs and policies | Unverified for this document; check before live use |
| Local compositing, document layers and adapter interfaces | PROPOSED engineering mechanisms |
| Score weights, pass thresholds and test sample sizes | PROPOSED; approve/calibrate before larger experiments |
| Style training, 3D editor, self-hosting, advanced routing | Later options, not MVP dependencies |
| Paid testing, keys, external artwork, main app changes, deployment | Require explicit authorization; no new permission granted here |

Key risks: visual drift across models; rigid pose controls; model discontinuation; hidden or delayed billing; low-resolution segment outputs; edits that break adjacent content; repeated generations and latency; overly complex prototype; unauthorized references/provider retention; proprietary and open-weight licensing; bias in artistic assessment. Mitigate with pinned versions, explicit test protocols, immutable assets, capability-aware adapters, bounded calls, rights checks, manual review and small incremental milestones.

## 17. Immediate next action

Approve a small experiment specification, safe original reference set, provider endpoints, budget/cap and initial quality rubric. Then, after explicit implementation approval, run the controlled experiment within the private MVP. Expand production functionality only after reviewing experimental evidence and agreeing on scope.

## 18. Validation boundaries

This strategy specifies proposed mechanisms and experiments. Provider capabilities, pricing and licensing require verification before use. Numerical scenarios and test thresholds are illustrative or proposed. No controlled benchmark results or implementation progress are claimed.

## 19. Sequence-first production and prototype validation

APPROVED: full-colour, webtoon-inspired vertical-scroll production and sequence-first storytelling. Korean manhwa remains a cultural and artistic reference; webtoon describes the digital storytelling format, not a specific publishing platform. The name of Manga Studio’s distinctive medium is undecided. The director plans narrative beats before selecting render scope. Each beat records viewpoint character, knowledge before/after, emotional intent, what is revealed or withheld, internal thought/dialogue, camera, action continuity, spatial orientation, visual focus, colour/light continuity and intended scroll gap. First-person camera is optional. Use original technique studies of The Glutton: Devourer of Kings, Solo Leveling and Omniscient Reader; do not reproduce protected expression.

PROPOSED document hierarchy: series → arc → chapter → scene → ordered sequence → illustration/lettering/effects. Support variable heights, whitespace, overlapping or borderless compositions and mobile preview. Store independent artwork versions, clipping, text and layout. Render segments at suitable resolution rather than assuming one extremely tall generation; test seams and continuity. Keep approved pixels and unrelated objects unchanged during local revisions.

Add to Stage B/C: subjective discovery and reaction sequence; dialogue and internal thought; suspense/reveal using scroll distance; combat with spatial continuity; quiet emotional scene; colour and lighting continuity. Evaluate on mobile viewport at intended scale, including text legibility, reveal timing, negative space, reading order and whether readers understand protagonist knowledge without explanation. Keep existing score weights pending calibration; add these checks under composition, intention and consistency. Record cost per accepted illustration, fixed-complexity sequence and chapter, plus attempts, human effort, resolution and scroll length; report shared asset allocation and zero-acceptance failures. Do not equate units of different complexity.

Private prototype objective: validate the minimal path within Story Map → Workshop → mobile reader after approval. All practical content creation and validation will take place within the private MVP; private assets require explicit consent before external transmission. Retain mock mode, server-side keys, preflight estimates, in-flight reservations, spending cap, immutable originals and audit logs. Test save/reopen, canon updates, lettering edits without regeneration, targeted revisions and export. No public deployment or implementation is authorized by this document. Animation is a later feasibility track (Higgsfield is only a candidate); separate rights and creator agreements are required.

## Changelog — 2.0 (22 December 2026)

- Rebased visual briefs, editable document model and experiments around full-colour vertical sequences.
- Added protagonist-centred storytelling, mobile acceptance checks and private prototype validation.
- Preserved model candidates, structural controls, comparative workflows, scoring, illustrative economics, logging, security and spending safeguards.

## Changelog — 2.1 (22 December 2026)

- Established the private MVP as the environment for original content creation, controlled experimentation and practical validation. No designated external test series is required. Preserved research, evaluation criteria, rights and spending safeguards.

## Changelog — 2.2 (22 December 2026)

- Clarified webtoon-inspired storytelling and vertical-scroll production terminology while retaining manhwa as a cultural and artistic reference. The medium name remains undecided; product requirements, research and architecture are unchanged.
