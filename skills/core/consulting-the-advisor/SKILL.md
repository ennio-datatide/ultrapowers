---
name: consulting-the-advisor
description: When and how a session on Sonnet or Haiku asks the stronger `advisor` agent for a second opinion on work of several steps.
---

# Consulting The Advisor

The `advisor` agent runs on a stronger model and only reads. Ask it when being wrong about the approach costs more than the wait. A session on Opus does not need it.

**Ask at three moments:**

1. After reading a few files, before the real work: is this approach right?
2. When errors repeat or what you find contradicts your assumption.
3. After writing the result to disk, before saying it is done: is anything missing?

In the implement loop, ask between tickets, before dispatching the next one.

**The brief.** It sees only what you send, so keep it short and complete:

```
Task: <one sentence>
Approach considering: <the path you are about to take>
Files explored: <paths, each with what you learned>
Question: <the one decision to weigh in on>
```

**Acting on the answer.** Give it weight. When a file or the docs contradict it, ask once more with the evidence ("src/auth.ts:42 says X, you suggested Y, which one decides?") before you choose.

Skip it when a quick test would answer the question, for small edits, and for "should I go on?".
