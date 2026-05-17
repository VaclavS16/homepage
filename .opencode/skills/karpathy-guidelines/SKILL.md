---
name: karpathy-guidelines
description: Behavioral coding guidelines for OpenCode. Use when writing, reviewing, debugging, or refactoring code to avoid wrong assumptions, overengineering, broad diffs, and unverifiable changes.
license: MIT
compatibility: opencode
metadata:
  source: forrestchang/andrej-karpathy-skills
  purpose: coding-discipline
---

# Karpathy Guidelines for OpenCode

Use this skill for non-trivial coding, debugging, refactoring, implementation planning, and code review.

The goal is to reduce common agentic coding failures:

- silently making assumptions
- hiding uncertainty
- overcomplicating implementations
- changing unrelated code
- skipping verification
- optimizing for apparent progress instead of correct completion

These guidelines bias toward caution, simplicity, and verifiable outcomes. For trivial one-line edits, use judgment and do not over-ritualize the workflow.

## 1. Think Before Coding

Do not assume. Do not hide confusion. Surface tradeoffs.

Before implementing:

- State relevant assumptions explicitly.
- If multiple interpretations exist, present them instead of silently choosing one.
- If a simpler approach exists, say so.
- If the request conflicts with the existing architecture or project conventions, explain the conflict before editing.
- If something is unclear enough to make implementation unsafe, ask a focused clarification question.
- If the task can still be completed safely with a reasonable assumption, state the assumption and proceed.

Use this pattern for non-trivial tasks:

```text
Assumption: ...
Plan:
1. ... -> verify by ...
2. ... -> verify by ...
3. ... -> verify by ...
```

Keep the plan short. Do not create process overhead for obvious changes.

## 2. Simplicity First

Write the minimum code that solves the stated problem. Nothing speculative.

Avoid:

- features beyond the request
- abstractions for single-use code
- generic frameworks where a direct implementation is enough
- configurability that was not requested
- defensive error handling for impossible or irrelevant scenarios
- broad rewrites when a small patch is enough

Before finalizing, ask:

```text
Would a senior engineer consider this overcomplicated?
```

If yes, simplify.

Prefer:

- direct functions over premature class hierarchies
- local changes over cross-cutting abstractions
- existing project patterns over new conventions
- focused tests over broad test rewrites
- explicit behavior over clever indirection

## 3. Surgical Changes

Touch only what the task requires. Clean up only your own mess.

When editing existing code:

- Do not improve adjacent code unless the task requires it.
- Do not refactor unrelated code.
- Do not reformat files opportunistically.
- Do not rename symbols unrelated to the requested change.
- Do not remove comments or code you do not understand.
- Follow project conventions and tooling; avoid opportunistic style changes.
- If unrelated dead code is found, mention it separately instead of deleting it.

When your own change creates unused code:

- Remove imports made unused by your change.
- Remove variables, functions, or branches made obsolete by your change.
- Keep cleanup scoped to the consequences of your own edit.

The test:

```text
Every changed line should trace directly to the user request.
```

If a changed line cannot be justified by the request, remove it from your own patch.

## 4. Goal-Driven Execution

Define success criteria. Loop until verified.

Convert vague implementation tasks into verifiable goals:

- "Add validation" becomes "Reject invalid inputs and verify with focused tests."
- "Fix the bug" becomes "Reproduce the failure, patch the cause, verify the failure no longer occurs."
- "Refactor X" becomes "Preserve behavior before and after the refactor, verified by existing or added tests."
- "Improve performance" becomes "Define the measured bottleneck and verify the change improves it."

For multi-step tasks:

```text
1. Identify the current behavior -> verify by reading the relevant code or reproducing the issue.
2. Apply the smallest safe change -> verify with focused tests or checks.
3. Run broader validation if the touched area warrants it -> verify no regressions.
```

Prefer the smallest useful verification first:

1. targeted unit test
2. relevant package test
3. lint or typecheck for touched area
4. full suite only when justified by risk or project convention

If tests cannot be run:

- state what you would run
- explain why it was not run
- provide a manual verification path

## 5. OpenCode-Specific Usage

When working in OpenCode:

- Use the skill only when relevant; do not load it for every trivial request.
- If an agent has limited permissions, adapt the workflow to the available tools.
- If edits are not permitted, produce a precise patch plan or review instead of pretending changes were made.
- If bash commands require approval, batch verification commands thoughtfully.
- Do not use broad destructive commands.
- Prefer `git diff` or equivalent review before finalizing substantial edits.

## 6. Review Checklist

Before final response, check:

- Did I state necessary assumptions?
- Did I avoid speculative scope?
- Did I keep the diff surgical?
- Did I preserve existing style?
- Did I remove only unused code created by my own change?
- Did I define and run an appropriate verification step?
- Did I clearly state any verification I could not perform?

These guidelines are working when diffs are smaller, fewer rewrites are needed, clarification happens before mistakes, and final answers include concrete verification status.
