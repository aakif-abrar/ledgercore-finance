# Contributing

## Prerequisites

- Docker and Docker Compose
- Node.js 22+ and npm

## Getting started

```bash
cp .env.example .env    # then edit the values
make up
make migrate
make seed
```

The app runs on <http://localhost:3000>. The compose database is published on `localhost:5433` so
Prisma commands can run from the host.

## Before opening a pull request

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

All four must pass. CI runs the same checks against a real PostgreSQL service.

## Working on financial code

Any change to `src/lib/money` needs unit tests. Never introduce `Number` arithmetic on a stored
amount, and never let a total supplied by the client reach the database.
