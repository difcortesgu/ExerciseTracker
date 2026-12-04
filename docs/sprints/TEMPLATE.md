# Sprint N — <Title>

Short template for sprint files. Agents use this file as the format reference, **not** earlier sprint files.
Keep the sprint file to planning and decisions; QA results go into `sprint-N-qa.md`, the design review into `sprint-N-review.md`.

**Status:** Planning | In progress | Done (date, commit, release build)
**Source:** `PLAN.md` §5 "Sprint N"; `BACKLOG.md` epic EN and the carry-overs pulled in; relevant ADRs.

## Sprint goal

One paragraph: what the user can do at the end of the sprint.

## Sprint demo criteria

1. Numbered, concrete steps the user runs in Expo Go on Android, with the expected result.
2. …
N. The same works in the release APK.

## Conventions

Only terms that are new in this sprint (link to earlier sprint files for the rest instead of repeating them).
- ACs are Given/When/Then; **(device)** marks ACs that only the phone checklist can check.
- Owners: core-dev (domain/application/infrastructure), ui-dev (presentation), architect (tooling/docs).

## Stories

### A. <Group>

#### SN-01 — <Title>
**Module:** <module> (<layers>) · **Owner:** <agent>
As the user, I want …, so that … (optional one line).
- **Given** …, **When** …, **Then** ….

## Work split

Phase 1 (architect): interfaces. Phase 2: parallel tasks, non-overlapping files per agent. Phase 3: QA.

## Interfaces

Filled in by the architect in Phase 1: file list and the ports, DTOs and public API names. Point to the source files for exact signatures instead of copying them here.

## Out of scope

Bullet list; each item that may come back goes into `BACKLOG.md` "Deferred".

## Definition of Done

See `docs/ENGINEERING_STANDARDS.md` §6. Add only the sprint-specific meaning of item 4 (DRY) and item 6 (Expo Go / release APK).

## Decisions

PO assumptions and user decisions, dated.

## Open questions

Numbered (Q1, Q2, …), each with the PO's recommended answer.
