# Ultrapowers repo conventions

## Buckets

Skills live in bucket folders under `skills/`:

- `flow/` — the five phases: grill, spec, tickets, implement, review
- `engineering/` — model-invoked disciplines the phases call
- `productivity/` — non-code tools
- `core/` — the rails: the router, and the skills that make the agent decide rather than ask
- `meta/` — skills about authoring skills
- `misc/` — real but off-path; **not promoted**

**Promoted buckets** (`flow`, `engineering`, `productivity`, `core`, `meta`) must appear in `.claude-plugin/plugin.json`'s `skills` array and in the README. **`misc/` must appear in neither** — that is what makes it cost no context.

Run `claude plugin validate . --strict` after touching a manifest.

## When to extract a skill

**Reuse is the reason to extract, not the test.** Discipline used by exactly one caller belongs inline in that caller, not in its own skill: every skill description sits in the agent's context on every turn whether it fires or not.

Verification, sub-agent dispatch, and branch finishing are inline inside `implement` and `review` for this reason. Before adding a skill, name its second caller. If there isn't one, inline it.

## Invocation

Ultrapowers inverts Matt Pocock's invocation model deliberately: his orchestrators are user-invoked (`disable-model-invocation: true`) because his readers are engineers who will type them. Ours are model-invoked and auto-chained, because our users will never be the index.

The exceptions are `wait-what`, `handoff`, `student-view` and `full-view`, which stay user-invoked. Firing `wait-what` unprompted means deciding someone looks confused, which is obnoxious.

## Language

Agent-facing text keeps the engineering vocabulary verbatim (`seam`, `tracer bullet`, `deep module`, `blast radius`, `frontier`) — the precision is what makes the skills work. User-facing text never surfaces those raw. `technicalComfort` in `~/.claude/ultrapowers-user-profile.json` selects the rendering.

## Attribution

Ultrapowers describes itself by what it does. Its influences get one short credit at the end of the README, and nowhere else. Some text still comes from [Matt Pocock's skills](https://github.com/mattpocock/skills) and [Superpowers](https://github.com/obra/superpowers) (both MIT), so both copyright lines stay in `LICENSE`. When porting a reference document, keep it verbatim where its precision is the value.
