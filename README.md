# InventoryTrackingApp (backend)

Spring Boot 4.1, Java 21, Maven, MySQL 8.4, Flyway, JWT. Inventory, purchases, sales, dealers, to-do tasks
and low-stock alerts for small businesses. See `CHANGES.md` for the list of production-readiness changes.

## Run it (development)

1. Start Docker Desktop, then in this folder: `docker compose up -d` (MySQL on port 3306).
2. Run `InventoryTrackingAppApplication` from IntelliJ, or `./mvnw spring-boot:run` (`mvnw.cmd` on Windows).
   The log should show `Successfully applied 4 migrations` and `Started InventoryTrackingAppApplication`.
3. Open http://localhost:8080/swagger-ui.html, or http://localhost:8080/actuator/health.

## Test it

| What | Command | Needs |
|---|---|---|
| Unit tests (rules and edge cases, about 175 tests) | `./mvnw test` | nothing else: no database, no Docker |
| End-to-end scenarios (about 200 checks over HTTP) | `python scripts/scenarios.py` | the app and MySQL running |
| Manual walkthrough | `http/inventory-tracker.http` | the app running |

`scripts/scenarios.py` creates test businesses in whatever database the app uses. Never run it against real data.

## Deploy (production)

The `prod` profile has no default secrets: the app will not start unless every required value is set, and it
refuses to start with the development JWT secret or a well-known database password.

1. Copy `.env.example` to `.env` and fill in every value (`JWT_SECRET` needs 32+ random characters:
   `openssl rand -base64 48`). Never commit `.env`.
2. Start the stack: `docker compose -f docker-compose.prod.yml --env-file .env up -d --build`
3. Put an HTTPS reverse proxy (Caddy, Nginx, or your cloud load balancer) in front of port 8080. Do not expose
   plain HTTP to the internet: passwords travel in the request body.
4. Register your own business once (set `REGISTRATION_ENABLED=true`, register, then set it back to `false` and restart).
5. Back up the database regularly:
   `docker exec <db-container> mysqldump -uroot -p"$DB_ROOT_PASSWORD" inventory_tracking > backup.sql`

| Environment variable | Meaning |
|---|---|
| `SPRING_PROFILES_ACTIVE=prod` | switches on the production settings (set by the Dockerfile) |
| `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | database connection (no defaults in `prod`) |
| `JWT_SECRET` | signing key, at least 32 characters |
| `CORS_ALLOWED_ORIGINS` | the address of your React app |
| `REGISTRATION_ENABLED` | `true` lets anyone create a business (default `false` in `prod`) |
| `JWT_TTL_MINUTES` | token lifetime, default 480 |
| `LOGIN_MAX_FAILURES`, `LOGIN_LOCK_MINUTES` | login lockout, default 5 failures and 15 minutes |
| `EMAIL_ALERTS_ENABLED`, `MAIL_HOST`... | optional email alerts |

## Layout

```
controller/   HTTP endpoints                     service/      business rules (+ listener/, scheduler/)
data/entity   tables as Java classes             data/repository   database access
data/enums    fixed value lists                  dto/request, dto/response   what goes in and out
security/     JWT, login lockout                 config/ exception/ util/
```

Database changes live in `src/main/resources/db/migration` (V1 schema, V2 optimistic locking, V3 checkout
idempotency key, V4 customer returns & refund tracking). Never edit a migration that has already run; add `V5__...sql` instead.
