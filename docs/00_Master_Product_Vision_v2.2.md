# Manga Studio — Master Product Vision

**Version:** 2.2 | **Date:** 22 December 2026 | **Status:** Founder-endorsed strategic direction; detailed specifications remain subject to approval and validation.

This document defines Manga Studio’s product vision, creator experience, strategic priorities and development principles. Its companion, `04_Image_Generation_Architecture_and_Testing_v2.2.md`, defines the visual production architecture and validation strategy. Adoption of these documents does not authorize implementation, paid API calls or deployment.

## 1. Vision

Manga Studio (working title) is an AI-powered creative ecosystem that enables anyone to transform their imagination into original full-colour illustrated serial stories, regardless of artistic experience.

Through **Vibe Designing**, creators collaborate with an intelligent creative partner that understands their intentions, helps develop ideas, presents creative possibilities and assists in bringing their stories to life. Whether starting with a thought, sketch, character, manuscript or unfinished comic, creators can explore, design, direct, draw and refine their work while retaining creative authority.

**Mission:** Remove the barriers between imagination and visual storytelling.

**Product promise:** Imagination should be the only prerequisite for beginning creation. This is an aspiration, not a guarantee of automated publication-ready output.

Manga Studio is not merely a text-to-image generator, a chatbot with a canvas, a rigid storyboard wizard, or a replacement for artists. Its differentiation is the combination of creative intelligence, visual production, editable project structure and persistent context.

## 2. Ecosystem and scope

- **Studio — APPROVED priority:** One integrated environment for creative development and production, from ideas through chapter assembly and export.
- **Readers and Publishing — APPROVED long-term direction:** Mobile-first vertical-scroll reading, publishing, discovery and reviews.
- **Community — APPROVED long-term direction:** Readership and communities around original series.
- **Original Animated Productions — APPROVED ambition, DEFERRED delivery:** Selected successful original series may receive short-form animated adaptations, subject to feasibility, rights, separate creator agreements and economics. Higgsfield is a candidate to evaluate, not a selected provider.
- **Format — APPROVED:** Vertical scrolling is the primary production and reading format; full-colour anime/manga-inspired illustration and webtoon-inspired storytelling, sequencing, dialogue placement and vertical-scroll pacing. Korean manhwa remains a cultural and artistic reference; webtoon refers to the digital storytelling format, not a specific publishing platform. The medium name is undecided. Desktop-friendly Studio is recommended; mobile reading is a required prototype experience. Public services are outside the immediate private prototype.

## 3. Creator audiences and personas

One Studio serves experienced artists and aspiring creators. Neither is an account type, separate product or enforced mode. A creator can move between manual, AI-assisted, collaborative and delegated workflows within the same project.

### Experienced artists

Preserve authorship and artistic identity. Bring sketches, completed artwork, optional composition guides and authorized references. Ask for help with backgrounds, poses, colouring, tones, composition, lettering, continuity or repetitive work without surrendering the rest of the artwork. Select what the AI may modify; preserve original assets and unaffected regions. Do not promise exact style replication before testing.

### Aspiring creators

Begin with incomplete ideas, not necessarily a finished manuscript. Explore possibilities, develop story and characters, discover an original visual identity, translate intentions into visual choices, assemble sequences and refine them. Artistic terminology should never be a requirement for getting started.

### Creator personas — PROPOSED design hypotheses

| Persona | Primary motivation | Design implication |
|---|---|---|
| Visionary | Realize an imagined concept | Natural-language entry and idea development |
| Director | Control creative decisions | Visual options, precise feedback and composition tools |
| Artist | Maintain and develop artistic identity | Reference control, selective editing and manual contribution |
| Storyteller | Express narrative and emotion | Story structure, pacing, continuity and expressive choices |
| Producer | Finish work efficiently | Batch assistance, project organization and bounded automation |
| Explorer | Discover possibilities | Low-friction experimentation and reversible alternatives |

These are overlapping behaviours that help design and research. Do not require a persona quiz or permanently classify users. Artist Mode and Director Mode are optional interaction concepts, not fixed workflows.

## 4. Vibe Designing

Vibe Designing applies the accessibility of vibe coding to visual storytelling. AI does more than execute prompts: it helps creators discover and articulate their intentions, offers alternatives, explains trade-offs, and translates decisions into editable work.

Six interconnected capabilities (endorsed concept; detailed design PROPOSED):

1. **Imagine:** Understand ideas, desired emotion and creative intent.
2. **Explore:** Discover worlds, characters, styles and visual possibilities.
3. **Direct:** Resolve meaningful artistic and narrative decisions.
4. **Create:** Produce stories, sketches, panels and sequences with manual and AI tools.
5. **Refine:** Review, edit, critique and improve without losing approved work.
6. **Remember:** Retrieve relevant canon, assets and approved creator preferences.

These are capabilities, not a compulsory sequence. Entry can be a scene, a character, a sketch, a blank project, a manuscript or an existing illustration. The system should continue from the creator's actual starting point.

### Adaptive involvement

- **Direct creation:** Proceed using established project knowledge when intent is clear and the creator permits it; present results for review.
- **Collaborative creation:** Offer meaningful alternatives when decisions materially affect the story or art.
- **Detailed direction:** Provide precise control over staging, pose, camera, composition, regions and individual elements.

These are levels of involvement, not separate account modes. Creators can switch at any time. Asking questions, creating roughs and seeking approvals should be proportionate to uncertainty, creative significance and spending authorization. Never silently replace approved work or exceed granted spending authority.

### Visual Decision Cards — PROPOSED

Visual Decision Cards provide a contextual visual communication system. Show alternatives with plain-language explanations and representative previews for framing, pose, lighting, expressions, composition, styles and narrative choices. Let the creator select, combine, reject or describe another option. Reusable licensed or original explanatory previews should be distinguished from dynamically generated project-specific roughs. Do not automatically spend image credits just to explain a familiar visual concept.

## 5. One AI Creative Partner

APPROVED direction: Studio provides one unified conversational AI Creative Partner. Its public name remains open. The creator should not have to manage agents, model names or prompt engineering.

Internal specialist perspectives are PROPOSED: creative direction, art direction, storytelling, cinematography, character design, worldbuilding, composition, editing, production and continuity. The exact taxonomy remains open; these perspectives need not be separate models or agents. The AI can invoke the relevant perspective automatically or at the creator's request.

Behaviour requirements:

- Understand the user's objective, not just literal words; ask only when an answer would materially change the result.
- Offer constructive critique, distinct alternatives and clear explanations without imposing taste.
- Apply serial visual and narrative principles: staging, emotional beats, silhouettes, line of action, exaggeration, perspective, camera, panel rhythm and reading flow.
- Explain material changes, uncertainty, costs and model limitations. Do not claim perfect consistency, exact reproduction or guaranteed editing fidelity.
- Respect approval state, project canon, author permissions and spending limits. Make AI contributions reviewable, reversible and rejectable.
- Use project context and authorized reference material rather than assuming all conversation history is available.

## 6. Persistent Project Intelligence

A project represents a work or series and contains chapters, scenes, sequences, panels, reusable assets and structured knowledge. Project intelligence is a product-level capability, not a promise that a model learns automatically or is fine-tuned.

| Intelligence | Contents |
|---|---|
| Character intelligence | Appearance, versions, turnarounds, expressions, personality, relationships, abilities and costume changes |
| Artistic intelligence / Style DNA | Approved examples, line weight, proportions, textures, detail, inks, tones, colour and visual constraints |
| Visual intelligence | Camera, composition, motion, lighting, effects and staging preferences |
| Narrative intelligence / Series Bible | Lore, timeline, locations, rules, plot threads, character arcs and continuity |
| Creator intelligence | Approved preferences, working habits, desired level of involvement and recurring decisions |
| Production state | Drafts, approved assets, sequence dependencies, versions, provenance and unresolved issues |

MVP direction: structured records, reference retrieval and editable summaries before complex memory systems or model training. Retrieve only relevant information; distinguish confirmed canon from suggestions. Preferences may be project-specific or explicitly authorized for reuse across projects. Provide review, correction and deletion controls. Never silently promote generated suggestions into canon. Versioned original assets should remain recoverable; retention and deletion policies must be transparent.

## 7. Studio modules and creator journey

| Module | Purpose |
|---|---|
| Home / entry | Prompt-led start, recent projects, blank project, import artwork, contextual attachments and optional format/genre/start choices |
| Project view | Chapters, sequences, cast, style and progress |
| Story Map / story development workspace | Collaborative premise, narrative direction, characters and development, worldbuilding, lore, relationships, conflicts, arcs, chapters, scenes, artistic direction, timeline and canon |
| Character development | Character concepts, alternative designs, approved sheets and versioned outfits/expressions |
| Style and visual identity | Style discovery, approved references and Style DNA |
| Storyboarding and composition | Scene beats, flexible composition, shot planning, visual options and roughs |
| Workshop / art production and editing | Generation at sequence/illustration/region scope, imports, selective revisions and version comparisons |
| Chapter assembly and export | Editable text and lettering, sequence ordering and scroll pacing, quality review and format-appropriate export |

These modules describe the long-term product, not an MVP feature commitment. A creator may enter any relevant module directly. The path from idea to chapter should remain flexible; avoid requiring completion of a character sheet or story map before every generation. Reuse approved assets when relevant.

## 8. Workspace and design principles

Retain `Manga Studio dashboard - Design system and styled screens(1).html` as the visual foundation. Update the Story Map, Workshop and mobile vertical-scroll reader rather than redesigning from scratch. The HTML must be inspected before detailed wireframe changes.

The proposed workspace uses a Figma-inspired zoomable canvas, adaptive left sidebar/icon rail, right AI conversation and floating direct-tool toolbar. Validate usability through prototypes. Suno is a structural reference for prompt-led entry, not branding to copy.

Proposed visual direction: near-black panels, restrained white accents, soft corners and a single subtle glow around the home prompt. Final colours, branding, app name and detailed styling remain EXPLORING. Do not put decorative placeholder illustrations into empty generation slots merely to fill space.

Direct tools should be available when faster or more precise than conversation: layout selection, region marking, brush/scribble feedback, bubble editing, alternative selection, undo, zoom and pan. This is a design principle, not a prohibition on useful future manual tools. The MVP need not compete with full professional drawing suites.

Represent sequences as editable project documents where practical: panel geometry, artwork, text, bubbles and selected effects can have independent state. Preserve the original image and unaffected content during edits where technically possible. Keep UI independent of whether a model generated a sequence segment or an illustration. Accessibility requires keyboard access, visible focus, labels, readable contrast and reduced motion. Validate usability with both creator audiences.

## 9. Image production strategy

The companion architecture document is authoritative for experiments and technical details.

Endorsed direction: adaptive hybrid production, selective generation and model-independent orchestration. Roughs-first is a promising method, not a mandatory pipeline. Use conventional software for deterministic tasks; use generative AI for creative tasks. Evaluate multi-illustration segments, individual illustrations and localized generation independently of the scroll layout. Optional composition guides must never impose rigid panel templates.

Start with a proven primary model and add an economical or specialized provider only when benchmarks justify the integration. Model routing, structural control, 3D posing, personal style adaptation and self-hosting are feasibility hypotheses or later options. Quality, cost and consistency must be measured together.

## 10. Rights, privacy and creator trust

Creators retain control over their contributions, approved references and creative decisions. Do not guarantee copyright ownership or legal protection of every AI-generated output; jurisdiction, provider terms and the degree of human authorship matter.

Require appropriate rights or permission for references and training inputs. Do not scrape artists' work or market unauthorized imitation of named artists. Describe styles through visual traits. Separate authorization for one-time references, reusable project references and optional future training. Do not promise that third-party services never retain or train on data until their actual contractual terms and configuration are verified. Investigate privacy, deletion, access control, provenance, moderation, licensing and age-appropriate safety before release.

Never send private creator artwork or confidential story material to external providers without explicit permission. Use original non-sensitive benchmark assets. Optional artist-owned style training remains PROPOSED, not authorized. Full foundation-model fine-tuning is DEFERRED. Obtain qualified IP/privacy legal advice before commercial release.

## 11. Business direction

The commercial GOAL is a $30/month minimum subscription with an AI budget of $8–10/month. Establish affordable chapter and sequence allowances from measured usage; no fixed output entitlement is approved. Currency must be explicitly confirmed before pricing decisions; technical benchmarks report USD separately. These are goals, not verified economics or promised customer entitlements.

Measure the full cost of accepted work, including failed attempts, references, language-model use, characters, styles, revisions and amortized reusable assets. Account separately for storage, hosting, taxes, payment fees, support and other overhead. Explore monthly credits, shorter-period reset limits, transparent usage counters, preflight estimates, optional top-ups and bring-your-own-key. No unlimited generation or fixed chapter guarantee until real usage distributions are understood.

## 12. Development methodology and governance

Founder has an artistic background and uses AI-assisted engineering rather than professional programming experience. Explain technical trade-offs in plain language. Prioritize product clarity, modular implementation, mock-first development, small reversible changes, security, privacy, cost controls, independent review and verification.

Evaluate a desktop-friendly web architecture using a modular codebase. Next.js, React and TypeScript are candidate technologies, subject to technical planning. Begin with mock interactions and a minimal image experimentation capability within the private MVP before enabling controlled live production functionality.

Development governance: use version control, independent code review, milestone-scoped pull requests and explicit founder approval before merges or deployment. No direct main-branch writes or autonomous agent merges. Confirm scope, provider, spending cap and permitted assets before paid testing. Keep secrets out of client code, logs and version control. GitHub is the shared source of truth. PROPOSED division, pending explicit approval: Claude handles wireframing, prototyping, frontend/backend, API integration and implementation; GPT handles product/creative direction, visual storytelling research, image experimentation, feature design and independent review. Founder approves scope and merges; independent review remains required.

## 13. Roadmap and gates

1. **Foundation:** Establish the product foundation, decision register and initial requirements.
2. **Feasibility:** Run small controlled comparisons within the private MVP; prove a minimum viable visual production path with measured costs.
3. **Prototype refinement:** Test adaptive entry, sketch import, visual decision cards, sequence editing and approval flows with representative artists and aspiring creators.
4. **MVP specification and build:** Choose scope based on evidence; recommended vertical slice is an original character/reference, scene, editable short vertical sequence, one targeted revision, approval/versioning and export. Define acceptance tests before authorizing MVP implementation.
5. **Expansion:** Persistent intelligence, advanced creative modules, reliable automation, broader formats and scale optimization, in evidence-driven increments.
6. **Ecosystem:** Readers and Publishing, Community and Original Animated Productions are later milestones; adaptation requires separate agreements and feasibility gates.

Do not build all six creative modules, ten perspectives or every model integration before the first vertical slice works.

## 14. Decision management and unresolved questions

Use APPROVED (founder accepted), IMPLEMENTED (built and verified), EXPLORING (under test), PROPOSED (awaiting specific approval), DEFERRED (postponed), REJECTED (not accepted), GOAL (target needing validation). Broad founder agreement with a strategy does not automatically approve every example, technical mechanism or implementation choice.

| Item | Status |
|---|---|
| Studio first; one Studio; one AI; creative authority; Vibe Designing | APPROVED direction |
| Adaptive hybrid generation and broader testing | Founder-endorsed direction; technical mechanisms EXPLORING |
| Six creative capabilities, three involvement levels, Visual Decision Cards, expanded project intelligence | Endorsed concepts; detailed specifications PROPOSED |
| Creator/AI personas and exact role taxonomy | PROPOSED |
| Editable layout and lettering | APPROVED product direction |
| Sequence/illustration/region routing, roughs, structural control, model selection | EXPLORING |
| $30 / $8–10 AI budget; sequence and chapter allowances | GOAL; allowances EXPLORING |
| 3D tooling, style training, self-hosting | PROPOSED later options |
| Final branding, medium name, export specifications, subscription mechanics, deployment architecture | EXPLORING |
| Full-model fine-tuning, animated production delivery | DEFERRED |

Open questions: currency and viable pricing; scroll export requirements; exact MVP feature boundaries; reference retention/provider terms; approval and editing granularity; model eligibility and quality thresholds; branding and AI name. Track in a decision register rather than resolving by assumption.

## 15. Project working instructions

Use this vision and the companion technical strategy as shared baseline. Organize threads as needed: 00 Vision/decisions; 01 Creator experience; 02 Readers; 03 UX/design; 04 AI systems and experimentation; 05 Engineering; 06 Business; 07 Rights/safety; 08 Research; 09 MVP/roadmap; 10 Implementation; 11 Brand. Add focused subthreads when useful. Maintain clear distinctions between ideas, decisions and implementation. Record evidence and blockers; challenge assumptions; avoid promising unverified capabilities. The founder retains final authority.

## 16. Validation boundaries

This document defines product intent and strategic decisions, not verified implementation or experimental results. Model performance, generation economics, consistency, editing fidelity and infrastructure requirements must be established through controlled testing. Maintain separate evidence records, technical specifications and implementation status reports.

## 17. Visual storytelling and collaborative authorship

APPROVED: sequence-first, protagonist-centred storytelling. Study narrative techniques in The Glutton: Devourer of Kings, Solo Leveling and Omniscient Reader without copying their artwork, characters, plot or distinctive expression. The reader experiences events alongside the protagonist, not necessarily through literal first-person camera. Track what the protagonist sees, knows, feels and discovers, and distinguish this from author knowledge. Use reactions, internal thoughts, cinematic framing, visual continuity, suspense, anticipation, dramatic reveals, combat choreography, implied motion and intentional negative space. Full-colour expressive illustrations should support narrative beats rather than merely decorate dialogue.

The Story Map is a living collaborative authoring workspace. AI acts as authoring partner, storyteller, creative director and artistic partner; the creator retains final authority. Ideas can be provisional, branched, approved or rejected. Story development and illustration can proceed in parallel; no complete manuscript or world bible is required. Canon changes must flag dependent scenes for review rather than silently rewriting them.

## 18. Private prototype objective

APPROVED objective: a functional private prototype for actual creation, illustration and refinement with controlled API integration. All practical content creation and validation will take place within the private MVP using original content developed there; use only explicitly authorized material and provider endpoints. Suggested acceptance slice: develop a scene in Story Map, approve relevant canon, generate and revise illustrations in Workshop, arrange editable lettering and spacing, preview on mobile, save/reopen versions and export. Mock-first tests within the MVP precede live calls; implementation, API spend and deployment require separate approval.

## Changelog — 2.0 (22 December 2026)

- Established full-colour vertical-scroll serial storytelling, protagonist-centred sequencing and progressive collaborative authoring.
- Defined four ecosystem pillars, retained HTML design foundation, private prototype objective and proposed collaboration split.
- Rebased production terminology and commercial measurement; preserved rights, intelligence, editing and governance requirements.

## Changelog — 2.1 (22 December 2026)

- Established the private MVP as the environment for original content creation, controlled experimentation and practical validation. No designated external test series is required. Preserved research, evaluation criteria, rights and spending safeguards.

## Changelog — 2.2 (22 December 2026)

- Clarified webtoon-inspired storytelling and vertical-scroll production terminology while retaining manhwa as a cultural and artistic reference. The medium name remains undecided; product requirements, research and architecture are unchanged.
