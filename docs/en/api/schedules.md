# Schedules

A schedule launches tests by itself at a time of the day — every day, or one day of the week — so that a person finds in
the morning what came of them in the night. It launches the tests of a campaign, against its environment, or files of
tests of the repository, against an environment. The process of the API is the scheduler: there is no queue nor other
process to run. When it starts, each active schedule waits for its next occurrence; when it stops, none launches anything.

| Route | Answer |
|---|---|
| `GET /api/schedules` | Every schedule, the latest made first, with its next occurrence and the latest execution it launched. |
| `POST /api/schedules` | Makes a schedule, active; `201` with it. |
| `POST /api/schedules/<id>/pause` | Pauses it: it launches nothing until it is resumed. |
| `POST /api/schedules/<id>/resumption` | Resumes it: it waits for its next occurrence. |
| `DELETE /api/schedules/<id>` | Removes it; `204`. The executions it launched stay, and keep its identifier. |

Every reading is given with `cache-control: no-store`; every answer that is not a success is a [problem](sessions.md#problems).
The shapes of the bodies are the types `ScheduleList`, `Schedule` and `SchedulePlan` of `@open-qa-stack/domain/sessions`.

## Making a schedule

```http
POST /api/schedules
content-type: application/json

{ "name": "Nightly", "timing": { "time": "03:12" }, "environment": "local" }
```

| Field | |
|---|---|
| `name` | What a person calls it; at most 200 characters, spaces around it left out. |
| `timing.time` | The time of the day, `HH:MM` on 24 hours, in the time zone of the machine the API runs on. |
| `timing.day` | `monday` … `sunday` for one day of the week; every day when left out. |
| `campaign` | The identifier of the campaign whose tests it launches, against the environment of the campaign. A campaign the instance does not keep, or one closed, is refused. |
| `environment` | For files of tests: the environment they run against; the only one the configuration declares when left out. One the configuration does not declare is refused. |
| `paths` | For files of tests: the files, relative to the test repository; every test when left out. |

A schedule of a campaign names no environment and no file. A time that is no time of the day is refused with
`schedule_refused`, whose detail says what to correct; a day that is none of the week, with `invalid_request`.

## At each occurrence

The tests are launched as [launching tests](executions.md#launching-tests) does, or as [a campaign](campaigns.md#launching-its-tests)
launches its own, in the turn of the sessions. Their execution has the origin `schedule` and names the schedule, and the
campaign for a schedule of a campaign.

What refuses the launch — a session or another launch that runs, a campaign closed since, an environment no longer
declared — launches nothing: the schedule keeps it as its `last` occurrence, with the `refusal`, and waits for the next.
An occurrence that came while the API was stopped, or while the schedule was paused, is not made up for.

A time a change of hour skips, as 02:30 on the night clocks go forward, comes an hour later; a time it repeats comes once.

## The list of the schedules

Each item of `GET /api/schedules` is a schedule — `id`, `name`, `timing`, what it launches, `active`, `createdAt` and its
`last` occurrence when one came — with `next`, the date of its next occurrence while it is active, and `lastExecution`,
the latest execution it launched: its `id`, `ranAt`, and how many of its tests `failed` out of `total`.

## Problems

| `code` | Status | When |
|---|---|---|
| `invalid_request` | `400` | The plan is not valid: the detail names the field at fault. |
| `unknown_schedule` | `404` | The instance keeps no schedule under the identifier. |
| `schedule_refused` | `422` | The plan cannot be made: a time that is none, a campaign unknown or closed, an environment not declared. |
