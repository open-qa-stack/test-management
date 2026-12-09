# Defects

**English** · [Français](../../fr/api/defects.md)

A defect is a problem a person reports from a test that failed. The instance keeps it in its own database, under a reference such as `D-12`, and follows it until the test passes again; no ticketing tool is called. The web console lists the defects, and reports one from the card of a test whose last run failed.

```http
POST /api/defects
content-type: application/json

{ "title": "The policy list ignores the state filter", "severity": "S2", "test": { "path": "apps/policy-management/tests/policies/policy-list/policy-list-nominal.spec.ts", "title": "List the policies of a customer" } }
```

## What a defect holds

- a title;
- how serious it is, its severity, from `S1` (blocking) to `S4` (cosmetic);
- a description;
- the test it comes from, and the execution it failed in.

## How a defect moves

1. A defect is `open` until the person marks it `fixed`.
2. Once fixed, its test has to run again: the defect waits until an execution after the fix ran the test and it passed. It then counts with the closed ones.
3. The person may close it, or open it again. Opening it again forgets when it was fixed and closed.

Each defect also comes with its `stage`: where it stands for the person who follows it.

| `stage` | |
|---|---|
| `open` | To deal with: reported, not marked fixed. |
| `to_replay` | Fixed; its test is to run again. |
| `replayed` | Fixed, and its test passed since. |
| `closed` | Closed. |

## Routes

These routes are the operation of the engine on the defects, put into HTTP.

| Route | Answer |
|---|---|
| `GET /api/defects` | The defects, the latest reported first, each with its stage, and how many each view holds: `{ items, counts: { open, toReplay, closed } }`, the type `DefectList`. |
| `POST /api/defects` | Keeps a reported defect (`{ title, severity, description?, test: { path, title }, execution? }`), open, and answers it with `201`. |
| `PATCH /api/defects/<id>` | Moves a defect (`{ "status", "version"? }`, the status one of `open`, `fixed` and `closed`) and answers it as it stands. |

- The shapes of the bodies are the types of `@open-qa-stack/domain/sessions`.
- Every answer is given with `cache-control: no-store`.
- Every answer that is not a success is a [problem](sessions.md#problems).

## Versions and concurrent moves

Each defect has a `version`: 1 once reported, plus one for each move.

- A move that gives the version it was made from is refused with `stale_version`, and nothing is applied, when another move replaced that version since.
- A move without a version is made from whatever stands.

## Problems

| `code` | Status | When |
|---|---|---|
| `invalid_request` | `400` | The body of a report has no title, a title over 200 characters, a severity that is none of `S1` to `S4`, a description over 10,000 characters, or no test; the body of a move names none of the three statuses, or a version that is not a whole number from 0. |
| `unknown_defect` | `404` | The instance keeps no defect of the reference. The detail says to list them with `GET /defects`. |
| `stale_version` | `409` | The move was made from a version of the defect another move replaced since. The detail says where it stands now and its version: read it again, then move it. |
| `defect_refused` | `409` | The defect cannot be moved there from where it stands: a closed defect is opened again before it is marked fixed. The detail says where it can go. |
