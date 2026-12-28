# Changes made for production readiness

Paths are relative to `src/main/java/com/inventory/inventorytrackingapp/` unless they start with `src/`.

## Security
| # | Change | Where |
|---|---|---|
| 1 | **Login lockout**: 5 wrong passwords lock an e-mail for 15 minutes (HTTP 429 + `Retry-After`) | new `security/LoginAttemptLimiter.java`; used in `service/AuthService.java` (`login`); new `exception/TooManyRequestsException.java`; handler `tooManyRequests` in `exception/GlobalExceptionHandler.java` |
| 2 | **No account enumeration by timing**: a password comparison always runs, even for unknown e-mails | `service/AuthService.java` (`login`, `dummyHash`) |
| 3 | **Registration switch**: `app.registration.enabled` (default `false` in production) closes `/api/auth/register` with 403 | `service/AuthService.java` (`register`); `src/main/resources/application.properties`, `application-prod.properties` |
| 4 | **Refuses to start with development secrets** in the `prod` profile (JWT secret, database password) | new `config/ProductionSafetyCheck.java` |
| 5 | **No defaults for secrets in production**: missing environment variables stop the app | new `src/main/resources/application-prod.properties` |
| 6 | **Swagger UI and API docs off in production** | `src/main/resources/application-prod.properties` (`springdoc.*.enabled=false`) |
| 7 | Shorter default token lifetime in production (8 hours) | `application-prod.properties` (`app.jwt.ttl-minutes`) |

## Correctness and robustness
| # | Change | Where |
|---|---|---|
| 8 | **Idempotent checkout**: an `Idempotency-Key` header makes a double click or retry return the original sale instead of selling twice | `controller/SaleController.java` (`checkout`); `service/SaleService.java` (`checkout(request, key)`, `cleanKey`); `data/entity/Sale.java` (`idempotencyKey`); `data/repository/SaleRepository.java` (`findByBusinessIdAndIdempotencyKey`); new migration `src/main/resources/db/migration/V3__add_sale_idempotency_key.sql` |
| 9 | **`GET /api/users/me`** so the React app can restore the session after a refresh | `controller/UserController.java` (`me`); `service/UserService.java` (`me`) |
| 10 | **Unpaged lists are capped at 500** (dealers, low-stock products) | `service/DealerService.java` (`MAX_LIST`); `service/ProductService.java` (`MAX_LIST`, `lowStock`) |

## Deployment
| # | Change | Where |
|---|---|---|
| 11 | Multi-stage **Dockerfile** (non-root user, production profile) | `Dockerfile`, `.dockerignore` |
| 12 | Production **Docker Compose** (app + MySQL, secrets from `.env`, health-checked start order) | `docker-compose.prod.yml`, `.env.example`; `.gitignore` now ignores `.env` |
| 13 | README: deployment steps and the environment-variable table | `README.md` |

## Tests added or changed
| Area | Where (`src/test/java/com/inventory/inventorytrackingapp/`) |
|---|---|
| Lockout rules (limit, expiry, reset, independence) | new `security/LoginAttemptLimiterTest.java` |
| Production safety check | new `config/ProductionSafetyCheckTest.java` |
| Login lockout through `AuthService`, closed registration, `/me` | `service/AuthAndUserServiceTest.java` (constructor updated, tests added) |
| Idempotent checkout | `service/SaleServiceTest.java` |
| HTTP 429 mapping | `exception/GlobalExceptionHandlerTest.java` |
| List caps | `service/ProductServiceTest.java`, `service/DashboardAndDealerServiceTest.java` |
| End-to-end: `/me`, idempotency, lockout | `scripts/scenarios.py` |

## Not done (recommended next)
Refresh tokens and logout, password reset by e-mail, rate limiting by IP address, integration tests against a real MySQL
(Testcontainers), HTTPS (done by your reverse proxy), automated database backups, and multi-location transfers.

## Audit fixes & inventory enhancements
| # | Change | Where |
|---|---|---|
| 14 | **CORS allows `Idempotency-Key` and exposes `Retry-After`** so browser checkouts and lockout timers work cross-origin | `security/SecurityConfig.java` |
| 15 | **Staff-safe receivable PO view** (`GET /api/purchases/receivable`) so staff can receive deliveries without exposing supplier costs | `controller/PurchaseController.java`, `service/PurchaseService.java`, `dto/response/ReceivablePurchaseResponse.java` |
| 16 | **Paid PO cancellation guard & PO short-close** (`POST /api/purchases/{id}/close`) | `service/PurchaseService.java`, `controller/PurchaseController.java` |
| 17 | **Production Docker & config hardening**: loopback port bind (`127.0.0.1:8080:8080`), container healthchecks, forwarded env vars, SMTP auth/STARTTLS, `ddl-auto=validate`, `server.shutdown=graceful`, `server.forward-headers-strategy=framework`, wildcard CORS check | `Dockerfile`, `docker-compose.prod.yml`, `.env.example`, `application.properties`, `application-prod.properties`, `config/ProductionSafetyCheck.java`, `data/entity/Business.java` |
| 18 | **Bounded login limiter memory** against random-email spraying | `security/LoginAttemptLimiter.java` |
| 19 | **Eliminated N+1 dealer balance queries & full low-stock entity loads** on dashboard/lists | `data/repository/PurchaseRepository.java`, `service/DealerService.java`, `data/repository/ProductRepository.java`, `service/DashboardService.java`, `service/ProductService.java` |
| 20 | **Timezone consistency, title truncation, `@NotNull Boolean active`, per-business daily alert isolation, Spring 7 deprecation fix** | `service/SettingsService.java`, `service/TaskService.java`, `service/PurchaseService.java`, `dto/request/UserUpdateRequest.java`, `service/AlertService.java`, `exception/GlobalExceptionHandler.java`, `pom.xml` |
| 21 | **Inventory feature gaps**: product/dealer restore, transaction list filters (sales, purchases, movements), staff price/discount guardrails, partial/full customer returns & refund tracking (`V4__add_sale_returns.sql`), profit/margin sales report & CSV exports (`/api/reports/**`) | `controller/ReportController.java`, `service/ReportService.java`, `service/SaleService.java`, `controller/SaleController.java`, `controller/ProductController.java`, `controller/DealerController.java`, `controller/StockController.java`, `src/main/resources/db/migration/V4__add_sale_returns.sql` |
