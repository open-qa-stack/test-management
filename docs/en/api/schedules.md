# Schedules

**English** · [Français](../../fr/api/schedules.md)

A schedule launches tests by itself at a time of the day, every day or on one day of the week, so that you find in the morning what came of them in the night. It launches either the tests of a campaign, against the environment of that campaign, or test files of the repository, against an environment.

```http
POST /api/schedules
content-type: application/json

{ "name": "Nightly", "timing": { "time": "03:12" }, "environment": "local" }
```

This runs every test of the repository against `local` at 03:12 each night.

The process of the API is the scheduler: there is no queue and no other process to run. When it starts, each active schedule waits for its next occurrence; when it stops, no schedule launches anything.

## Routes

| Route | Answer |
|---|---|
| `GET /api/schedules` | Every schedule, the latest made first, with its next occurrence and the latest execution it launched. |
| `POST /api/schedules` | Makes a schedule, active; `201` with it. |
| `POST /api/schedules/<id>/pause` | Pauses it: it launches nothing until it is resumed. |
| `POST /api/schedules/<id>/resumption` | Resumes it: it waits for its next occurrence. |
| `DELETE /api/schedules/<id>` | Removes it; `204`. The executions it launched stay, and keep its identifier. |

- Every reading is answered with `cache-control: no-store`.
- Every answer that is not a success is a [problem](sessions.md#problems).
- The shapes of the bodies are the types `ScheduleList`, `Schedule` and `SchedulePlan` of `@open-qa-stack/domain/sessions`.

## Making a schedule

| Field | |
|---|---|
| `name` | What a person calls it; at most 200 characters, surrounding spaces removed. |
| `timing.time` | The time of the day, `HH:MM` on 24 hours, in the time zone of the machine the API runs on. |
| `timing.day` | `monday` … `sunday` for one day of the week; every day when left out. |
| `campaign` | The identifier of the campaign whose tests it launches, against the environment of the campaign. A campaign the instance does not keep, or a closed one, is refused. |
| `environment` | For test files: the environment they run against. When left out, the only one the configuration declares. One the configuration does not declare is refused. |
| `paths` | For test files: the files, relative to the test repository. Every test when left out. |

- A schedule of a campaign names no environment and no file.
- A time that is not a time of the day is refused with `schedule_refused`, whose detail says what to correct.
- A day that is not a day of the week is refused with `invalid_request`.

## At each occurrence

The tests are launched as [launching tests](executions.md#launching-tests) does, or as [a campaign](campaigns.md#launching-its-tests) launches its own, taking their turn with the sessions. Their execution has the origin `schedule` and names the schedule, and also the campaign for a schedule of a campaign.

When something refuses the launch, nothing is launched: the schedule keeps it as its `last` occurrence, with the `refusal`, and waits for the next one. A launch is refused when:

- a session or another launch runs;
- the campaign was closed since;
- the environment is no longer declared.

Missed occurrences are not made up for: an occurrence that came while the API was stopped, or while the schedule was paused, is skipped.

Daylight saving time:

- a time the clock change skips, such as 02:30 on the night clocks go forward, comes an hour later;
- a time it repeats comes once.

## The list of the schedules

Each item of `GET /api/schedules` is a schedule with:

- `id`, `name`, `timing`, what it launches, `active`, `createdAt`, and its `last` occurrence once one came;
- `next`: the date of its next occurrence, while it is active;
- `lastExecution`: the latest execution it launched, with its `id`, `ranAt`, and how many of its tests `failed` out of `total`.

## Problems

| `code` | Status | When |
|---|---|---|
| `invalid_request` | `400` | The plan is not valid: the detail names the field at fault. |
| `unknown_schedule` | `404` | The instance keeps no schedule under the identifier. |
| `schedule_refused` | `422` | The plan cannot be made: a time that does not exist, a campaign unknown or closed, an environment not declared. |
