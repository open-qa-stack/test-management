# The database

**English** · [Français](../../fr/api/database.md)

An instance keeps its state in one database. The API shares it with the `oqas` commands run on the same test repository, and with nothing else. By default it is a SQLite file in the state folder of the test repository; give the API the URL of another database, such as a PostgreSQL server, to keep it there instead.

To keep it on a PostgreSQL server, apply the migrations before the API starts:

```sh
pnpm --filter @open-qa-stack/api build
OQAS_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm --filter @open-qa-stack/api migrate
```

## Who applies the migrations

- **On a SQLite file**, the API applies the migrations itself when it starts, as the `oqas` command does when it comes first. You have nothing to run.
- **On a server**, applying them stays a command of the API, shown above. It reads the URL of the database from [its configuration](running.md#configuration).

## Where to read more

The databases it supports, its tables, its migrations and its tests are described with the package that holds them, `@open-qa-stack/store`: see [the database](../contributing/database.md).
