---
description: Review the current session and produce concrete recommendations for improving collaboration in the next one.
---

Review the current session only and produce a practical collaboration retrospective.

If the user provided extra text, treat it as additional review focus:
$ARGUMENTS

Your job is to identify what made the session less efficient and how to improve the next one.

Use the session itself as the primary evidence source. Also evaluate whether repository-level instructions contributed to the outcome, especially:

- `AGENTS.md`
- Any skill that was loaded or should have been loaded during the session

Consider whether those instructions were missing, ambiguous, too weak, overly broad, or not operational enough to prevent the observed problem.

Analyze at least these areas:

- Misunderstandings: places where the user and assistant were not aligned, where the same issue had to be revisited, or where instructions had to be clarified multiple times.
- Weak assumptions: places where the assistant guessed, inferred too much, chose a direction too early, or operated on assumptions that should have been verified first.
- Style mismatches: places where the assistant's code, review style, workflow, or communication style did not match the team's expectations and the user had to correct or steer it.
- Other collaboration problems: any recurring friction, avoidable detours, missing tools or capabilities, unnecessary verbosity, insufficient verification, poor scoping, or similar issues.

Rules:

- Base the review on evidence from the current session. Do not invent problems.
- When recommending instruction changes, tie them to a concrete session example.
- Prefer specific observations over generic feedback.
- If there is no evidence for a category, explicitly say `None found`.
- Focus on process and collaboration quality, not on defending earlier decisions.
- Be direct. Avoid praise unless it adds signal.
- Turn every important problem into a concrete recommendation for the next session.

Required output format:

## Collaboration Retrospective

### What slowed us down
- 3 to 7 bullets with the highest-impact issues.

### Findings
For each finding, include:
- Category: misunderstanding, style mismatch, weak assumption, or other
- Evidence: brief description of what happened in this session
- Impact: why it cost time or quality
- Next-session adjustment: exactly what we should do differently next time

### Recommended Working Agreement For Next Session
- 3 to 7 clear rules or defaults we should follow next time

### Repo Instruction Updates
- Recommend concrete updates to `AGENTS.md` that would likely prevent the same problems next time.
- Recommend concrete updates to any skill used in the session if its guidance was missing, ambiguous, or too weak.
- If no updates are needed for `AGENTS.md` or any skill, explicitly say `None recommended`.

### Command Improvements
- Suggest improvements to this retrospective command itself if the output missed useful information or should ask for a different structure next time.

If possible, end with a short `Start next session with:` block containing a concise instruction set the user can paste at the beginning of the next chat.
