# The database is published on localhost:5433 so schema commands run from the host.
HOST_DATABASE_URL ?= postgresql://ledgercore:$(or $(POSTGRES_PASSWORD),ledgercore)@localhost:5433/ledgercore

.PHONY: up down logs migrate seed test lint typecheck build

up:
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f

migrate:
	DATABASE_URL="$(HOST_DATABASE_URL)" npx prisma migrate deploy

seed:
	DATABASE_URL="$(HOST_DATABASE_URL)" npx tsx prisma/seed.ts

test:
	npm test

lint:
	npm run lint

typecheck:
	npm run typecheck

build:
	npm run build
