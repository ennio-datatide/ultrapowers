---
name: visual-design
description: Hands every design task in the flow to Impeccable, which ultrapowers installs as a dependency, and makes the user choose the design direction from three options before anything is built. Use when grill's idea includes a UI, or implement is building or changing a visual seam.
---

# Visual Design

Ultrapowers brings the method; [Impeccable](https://github.com/pbakaus/impeccable) brings the design. It is
installed with ultrapowers as a dependency (`impeccable@ultrapowers`), so its `impeccable` skill is always
there. This skill decides when to call it and keeps the flow's rules from overriding its choices.

## When to call Impeccable

Call the Skill tool with "impeccable", passing the job in plain words as its argument:

| Moment in the flow | Argument |
|---|---|
| Grill, the idea includes a UI | `shape <the surface or feature>`, then, if there is no PRODUCT.md, `init` |
| Implement, a new page, screen or flow | the request as the user put it (Impeccable routes it to its new-work flow) |
| Implement, refining an existing surface | the named move when the problem names one (`layout`, `typeset`, `bolder`, `quieter`, `distill`, `colorize`, `animate`, `delight`), otherwise `polish <target>` |
| Review | handled by [design-review](../design-review/SKILL.md) |

Follow what Impeccable's skill says from there, including its setup step and its references. Do not
paraphrase it from memory.

Ignore Impeccable's own update notices (`npx impeccable update`) and do not pass them on: its version
comes with ultrapowers, pinned to one that has been tested with this flow.

## The user chooses the direction

Choosing how a design looks is the user's decision, not one to make for them. This is a **sanctioned
checkpoint**: [no-permission-asks](../../core/no-permission-asks/SKILL.md) and
[autonomous-decision](../../core/autonomous-decision/SKILL.md) do not apply to it.

- **A new surface or a new look:** before any code, the user sees **three options** and picks one. Use
  Impeccable's own decision step (its decision page or comps) whenever it offers one; it already deals
  three. If it presents fewer, or the harness has no page to show, give three distinct directions in chat,
  each with its look, its first screen and its honest risk, plus the plain conventional option. Ask for the pick with the AskUserQuestion menu: one option per direction, with a `preview` sketch of its first screen, and no option marked as recommended.
- **Never pick for them.** Do not recommend one so strongly that the choice is a formality, and do not
  start building while waiting. Put `<skill-checkpoint>design-direction</skill-checkpoint>` in the message
  that asks, and stop.
- **After the pick,** build that direction as chosen, not a safer version of it.
- **Extending a surface that already has a look** (a section, a component, a state) inherits it. No three
  options there; that would turn every small change into a redesign.

## Where the parts come from

The look is always ours: DESIGN.md and the direction the user picked. For how a part works, take the first
of these that does the job:

1. **What the project already uses.** If it has a component library, stay with it. Never add a second one.
2. **What the browser gives.** Buttons, links, plain fields, checkboxes, radio buttons, `<details>`,
   `<video controls>`, scroll snap for carousels, and `<dialog>` for a simple dialog.
3. **[Base UI](https://base-ui.com) (`@base-ui/react`), in React projects,** for the parts that are hard to
   get right by hand: menus and submenus, a site menu with panels, tooltips and popovers, lists with search,
   messages that appear and leave. It has no look of its own, so style it from DESIGN.md. Install it through
   [vet-before-install](../vet-before-install/SKILL.md), at an exact version.

Do not bring in a library with its own look (Astryx, Material UI and the like) unless the user asks for it.
Its ideas can be borrowed without it. When neither the browser nor Base UI has the part, a date range
calendar for example, build it by hand on top of theirs.

Whatever the source, try each part with the mouse, with only the keyboard and at phone width, including its
waiting, error and empty states, before calling it done.

## Where the design context lives

Impeccable keeps `PRODUCT.md` and `DESIGN.md` at the project root. Those are the only design files. If an
older project has `docs/ultrapowers/design/PRODUCT.md` or `DESIGN.md`, merge them into the root files once
and delete the old ones, so there is never a second copy to drift.

## If Impeccable is missing

If the `impeccable` skill is not available, the dependency was removed or disabled. Tell the user in one
sentence and run `claude plugin install impeccable@ultrapowers`, then ask them to restart Claude Code. Do
not design without it.
