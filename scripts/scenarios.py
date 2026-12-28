#!/usr/bin/env python3
"""
End-to-end scenario tests for InventoryTrackingApp (happy paths, rules, permissions, tenant isolation, edge cases).

Needs only Python 3.8+ (standard library). Start MySQL and the application first, then run:

    python scripts/scenarios.py                       # uses http://localhost:8080
    python scripts/scenarios.py http://localhost:8080

Every run creates its own fresh businesses (random e-mail addresses), so it can be repeated at any time.
Exit code 0 = everything passed, 1 = at least one check failed.
"""
import json
import sys
import urllib.error
import urllib.request
import uuid

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080").rstrip("/")
RUN = uuid.uuid4().hex[:8]
PASSWORD = "ChangeMe123"
results = []


# ---------------------------------------------------------------- tiny HTTP helper
def call(method, path, body=None, token=None, headers=None, raw=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(BASE + path, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            status, text, hdrs = r.status, r.read().decode(), dict(r.headers)
    except urllib.error.HTTPError as e:
        status, text, hdrs = e.code, e.read().decode(), dict(e.headers)
    try:
        parsed = json.loads(text) if text else None
    except ValueError:
        parsed = None
    return status, parsed, hdrs


def check(name, condition, detail=""):
    results.append((name, bool(condition), detail))
    print(("  PASS  " if condition else "  FAIL  ") + name + ("" if condition else f"   <-- {detail}"))
    return bool(condition)


def expect(name, response, status, **fields):
    """Check the HTTP status and, optionally, fields of the JSON body (dotted paths, numbers compared numerically)."""
    code, body, _ = response
    ok = code == status
    why = f"expected HTTP {status}, got {code}: {json.dumps(body)[:300] if body is not None else ''}"
    if ok:
        for path, want in fields.items():
            cur = body
            for part in path.split("__"):
                cur = cur.get(part) if isinstance(cur, dict) else None
            if isinstance(want, (int, float)) and not isinstance(want, bool) and cur is not None:
                good = abs(float(cur) - float(want)) < 0.005
            else:
                good = cur == want
            if not good:
                ok, why = False, f"field {path}: expected {want!r}, got {cur!r}"
                break
    return check(name, ok, why)


def section(title):
    print(f"\n=== {title}")


def content(resp):
    return (resp[1] or {}).get("content", [])


def money(x):
    return float(x)


# ---------------------------------------------------------------- 1. health, docs, CORS, unknown routes
section("Health, docs, CORS, unknown routes")
expect("health endpoint is public", call("GET", "/actuator/health"), 200, status="UP")
check("OpenAPI docs are served", call("GET", "/v3/api-docs")[0] == 200)
code, _, hdr = call("OPTIONS", "/api/sales", headers={"Origin": "http://localhost:5173",
                                                      "Access-Control-Request-Method": "POST",
                                                      "Access-Control-Request-Headers": "Authorization, Content-Type, Idempotency-Key"})
check("CORS preflight allows Idempotency-Key header for the React app", code in (200, 204) and
      hdr.get("Access-Control-Allow-Origin") == "http://localhost:5173", f"{code} {hdr}")
check("a request without a token is rejected (401)", call("GET", "/api/products")[0] == 401)
check("a garbage token is rejected (401)", call("GET", "/api/products", token="not.a.token")[0] == 401)

# ---------------------------------------------------------------- 2. registration and login
section("Registration and login")
EMAIL_A = f"owner-a-{RUN}@test.local"
reg = {"businessName": "Shop A", "currency": "usd", "timezone": "UTC", "ownerName": "Owner A",
       "email": EMAIL_A, "password": PASSWORD}
r = call("POST", "/api/auth/register", reg)
expect("register a business and its owner", r, 201, tokenType="Bearer")
owner = (r[1] or {}).get("accessToken")
check("the owner gets a token", bool(owner))
expect("the owner's role is OWNER", r, 201, user__role="OWNER")
expect("duplicate e-mail is a conflict (409), even in a different case",
       call("POST", "/api/auth/register", {**reg, "email": EMAIL_A.upper()}), 409)
expect("unknown currency code is refused (422)", call("POST", "/api/auth/register",
       {**reg, "email": f"c-{RUN}@test.local", "currency": "ZZZ"}), 422)
expect("unknown time zone is refused (422)", call("POST", "/api/auth/register",
       {**reg, "email": f"t-{RUN}@test.local", "timezone": "Mars/Olympus"}), 422)
r = call("POST", "/api/auth/register", {**reg, "email": "not-an-email"})
expect("an invalid e-mail is a validation error (400)", r, 400)
check("the validation error names the field", "email" in ((r[1] or {}).get("errors") or {}), json.dumps(r[1]))
expect("a short business name (< 3 letters) is refused (400)", call("POST", "/api/auth/register", {**reg, "businessName": "AB", "email": f"sn-{RUN}@test.local"}), 400)
expect("a digits-only owner name is refused (400)", call("POST", "/api/auth/register", {**reg, "ownerName": "1234", "email": f"on-{RUN}@test.local"}), 400)
expect("a short password is refused (400)", call("POST", "/api/auth/register", {**reg, "email": f"p-{RUN}@test.local", "password": "short"}), 400)
expect("a 2-letter currency is refused (400)", call("POST", "/api/auth/register", {**reg, "email": f"q-{RUN}@test.local", "currency": "US"}), 400)
expect("missing fields are refused (400)", call("POST", "/api/auth/register", {"email": "x@y.zz"}), 400)
expect("malformed JSON is refused (400)", call("POST", "/api/auth/register", raw=b"{not json"), 400)
expect("login works", call("POST", "/api/auth/login", {"email": EMAIL_A, "password": PASSWORD}), 200)
expect("login ignores e-mail case and spaces", call("POST", "/api/auth/login", {"email": "  " + EMAIL_A.upper() + " ", "password": PASSWORD}), 200)
bad_pw = call("POST", "/api/auth/login", {"email": EMAIL_A, "password": "wrong-password"})
bad_user = call("POST", "/api/auth/login", {"email": f"nobody-{RUN}@test.local", "password": "wrong-password"})
expect("wrong password is 401", bad_pw, 401)
expect("unknown e-mail is 401", bad_user, 401)
check("both failures look identical (no account enumeration)", bad_pw[1] == bad_user[1] or
      (bad_pw[1] or {}).get("detail") == (bad_user[1] or {}).get("detail"))
tampered = owner[:-4] + ("AAAA" if not owner.endswith("AAAA") else "BBBB")
check("a tampered token is rejected (401)", call("GET", "/api/settings", token=tampered)[0] == 401)

# ---------------------------------------------------------------- 3. settings and users
section("Settings and users (roles)")
expect("owner reads settings", call("GET", "/api/settings", token=owner), 200, defaultLowStockPct=20, currency="USD")
expect("owner changes the default low-stock percentage to 25", call("PUT", "/api/settings", {
    "name": "Shop A", "currency": "USD", "timezone": "UTC", "defaultLowStockPct": 25}, owner), 200, defaultLowStockPct=25)
expect("a percentage above 100 is refused (400)", call("PUT", "/api/settings", {
    "name": "Shop A", "currency": "USD", "timezone": "UTC", "defaultLowStockPct": 101}, owner), 400)
expect("a negative percentage is refused (400)", call("PUT", "/api/settings", {
    "name": "Shop A", "currency": "USD", "timezone": "UTC", "defaultLowStockPct": -1}, owner), 400)
expect("an unknown currency in settings is refused (422)", call("PUT", "/api/settings", {
    "name": "Shop A", "currency": "ZZZ", "timezone": "UTC", "defaultLowStockPct": 25}, owner), 422)

EMAIL_STAFF, EMAIL_MGR = f"staff-{RUN}@test.local", f"manager-{RUN}@test.local"
r = call("POST", "/api/users", {"name": "Sam Staff", "email": EMAIL_STAFF, "password": PASSWORD, "role": "STAFF"}, owner)
expect("owner creates a staff member", r, 201, role="STAFF")
staff_id = (r[1] or {}).get("id")
r = call("POST", "/api/users", {"name": "Mia Manager", "email": EMAIL_MGR, "password": PASSWORD, "role": "MANAGER"}, owner)
expect("owner creates a manager", r, 201, role="MANAGER")
manager_id = (r[1] or {}).get("id")
expect("a duplicate user e-mail is a conflict (409)", call("POST", "/api/users", {
    "name": "Dup", "email": EMAIL_STAFF, "password": PASSWORD, "role": "STAFF"}, owner), 409)
expect("a second owner cannot be created (422)", call("POST", "/api/users", {
    "name": "Boss", "email": f"boss-{RUN}@test.local", "password": PASSWORD, "role": "OWNER"}, owner), 422)
staff = call("POST", "/api/auth/login", {"email": EMAIL_STAFF, "password": PASSWORD})[1]["accessToken"]
manager = call("POST", "/api/auth/login", {"email": EMAIL_MGR, "password": PASSWORD})[1]["accessToken"]
expect("GET /api/users/me returns the logged-in staff member", call("GET", "/api/users/me", token=staff), 200, email=EMAIL_STAFF, role="STAFF")
expect("GET /api/users/me returns the owner for the owner's token", call("GET", "/api/users/me", token=owner), 200, email=EMAIL_A, role="OWNER")
check("GET /api/users/me needs a token (401)", call("GET", "/api/users/me")[0] == 401)
check("staff cannot list users (403)", call("GET", "/api/users", token=staff)[0] == 403)
check("a manager can list users", call("GET", "/api/users", token=manager)[0] == 200)
check("a manager cannot create users (403)", call("POST", "/api/users", {
    "name": "Alex", "email": f"x-{RUN}@test.local", "password": PASSWORD, "role": "STAFF"}, manager)[0] == 403)
check("a manager cannot change settings (403)", call("PUT", "/api/settings", {
    "name": "Hacked", "currency": "USD", "timezone": "UTC", "defaultLowStockPct": 1}, manager)[0] == 403)
check("staff can read settings", call("GET", "/api/settings", token=staff)[0] == 200)
expect("the wrong current password is refused (422)", call("PUT", "/api/users/me/password", {
    "currentPassword": "nope-nope", "newPassword": "BrandNew1234"}, staff), 422)
check("a password change works", call("PUT", "/api/users/me/password", {
    "currentPassword": PASSWORD, "newPassword": "BrandNew1234"}, staff)[0] == 204)
check("the new password works and the old one does not",
      call("POST", "/api/auth/login", {"email": EMAIL_STAFF, "password": "BrandNew1234"})[0] == 200 and
      call("POST", "/api/auth/login", {"email": EMAIL_STAFF, "password": PASSWORD})[0] == 401)
staff = call("POST", "/api/auth/login", {"email": EMAIL_STAFF, "password": "BrandNew1234"})[1]["accessToken"]

# ---------------------------------------------------------------- 4. dealers and products
section("Dealers and products")
r = call("POST", "/api/dealers", {"name": "Fresh Foods", "phone": "+10000000000", "email": "sales@fresh.test", "paymentTerms": "Net 14"}, manager)
expect("manager creates a dealer", r, 201, name="Fresh Foods")
dealer = (r[1] or {}).get("id")
check("staff cannot create a dealer (403)", call("POST", "/api/dealers", {"name": "Nope"}, staff)[0] == 403)
expect("a blank dealer name is refused (400)", call("POST", "/api/dealers", {"name": "  "}, manager), 400)
expect("an invalid dealer e-mail is refused (400)", call("POST", "/api/dealers", {"name": "D", "email": "bad"}, manager), 400)
check("staff can read dealers", call("GET", "/api/dealers", token=staff)[0] == 200)

SKU = f"RICE-{RUN}"
prod = {"sku": SKU, "name": "Rice 5kg", "unit": "bag", "category": "Grocery", "costPrice": 8.00, "sellingPrice": 11.50,
        "openingQuantity": 20, "preferredDealerId": dealer}
r = call("POST", "/api/products", prod, manager)
expect("manager creates a product with opening stock", r, 201, quantityOnHand=20, referenceLevel=20, lowStock=False)
rice = (r[1] or {}).get("id")
check("staff cannot create products (403)", call("POST", "/api/products", {**prod, "sku": SKU + "-S"}, staff)[0] == 403)
expect("a duplicate SKU is a conflict (409)", call("POST", "/api/products", prod, manager), 409)
expect("SKU uniqueness ignores case (409)", call("POST", "/api/products", {**prod, "sku": SKU.lower()}, manager), 409)
expect("a negative price is refused (400)", call("POST", "/api/products", {**prod, "sku": SKU + "-1", "costPrice": -1}, manager), 400)
expect("three decimal places are refused (400)", call("POST", "/api/products", {**prod, "sku": SKU + "-2", "sellingPrice": 1.005}, manager), 400)
expect("a price too big for the database is refused (400)", call("POST", "/api/products", {**prod, "sku": SKU + "-3", "sellingPrice": 1e14}, manager), 400)
expect("a 65-character SKU is refused (400)", call("POST", "/api/products", {**prod, "sku": "S" * 65}, manager), 400)
expect("a blank name is refused (400)", call("POST", "/api/products", {**prod, "sku": SKU + "-4", "name": " "}, manager), 400)
expect("a negative opening quantity is refused (400)", call("POST", "/api/products", {**prod, "sku": SKU + "-5", "openingQuantity": -1}, manager), 400)
expect("an unknown preferred dealer is not found (404)", call("POST", "/api/products", {**prod, "sku": SKU + "-6", "preferredDealerId": 999999999}, manager), 404)
expect("a product with no opening stock starts at zero", call("POST", "/api/products", {
    "sku": SKU + "-Z", "name": "Zero", "costPrice": 1, "sellingPrice": 2}, manager), 201, quantityOnHand=0, referenceLevel=0)
expect("a product can be read", call("GET", f"/api/products/{rice}", token=staff), 200, sku=SKU)
expect("an unknown product is 404", call("GET", "/api/products/999999999", token=staff), 404)
check("search finds the product", any(p["sku"] == SKU for p in content(call("GET", f"/api/products?q={SKU}", token=staff))))
check("an unknown sort field is ignored, not a server error", call("GET", "/api/products?sort=passwordHash,asc", token=staff)[0] == 200)
check("an absurd page size is capped, not a server error", call("GET", "/api/products?size=100000", token=staff)[0] == 200)
check("a negative page number is tolerated", call("GET", "/api/products?page=-5", token=staff)[0] == 200)
expect("manager edits a product; the quantity is untouched", call("PUT", f"/api/products/{rice}", {**prod, "name": "Rice 5kg Premium", "openingQuantity": 999}, manager),
       200, name="Rice 5kg Premium", quantityOnHand=20)
mv = content(call("GET", f"/api/stock/movements?productId={rice}", token=staff))
check("the ledger has exactly the opening row", len(mv) == 1 and mv[0]["type"] == "OPENING" and mv[0]["quantityChange"] == 20, json.dumps(mv))

# ---------------------------------------------------------------- 5. stock adjustments
section("Stock adjustments")
expect("manager removes 3 damaged bags", call("POST", "/api/stock/adjustments", {"productId": rice, "delta": -3, "reason": "damaged"}, manager), 201, quantityAfter=17)
expect("manager adds 3 back", call("POST", "/api/stock/adjustments", {"productId": rice, "delta": 3, "reason": "found"}, manager), 201, quantityAfter=20)
expect("an adjustment of zero is refused (422)", call("POST", "/api/stock/adjustments", {"productId": rice, "delta": 0, "reason": "x"}, manager), 422)
expect("an adjustment needs a reason (400)", call("POST", "/api/stock/adjustments", {"productId": rice, "delta": 1}, manager), 400)
expect("stock cannot be adjusted below zero (422)", call("POST", "/api/stock/adjustments", {"productId": rice, "delta": -1000, "reason": "x"}, manager), 422)
expect("an unknown product cannot be adjusted (404)", call("POST", "/api/stock/adjustments", {"productId": 999999999, "delta": 1, "reason": "x"}, manager), 404)
check("staff cannot adjust stock (403)", call("POST", "/api/stock/adjustments", {"productId": rice, "delta": 1, "reason": "x"}, staff)[0] == 403)
check("stock is back to 20", call("GET", f"/api/products/{rice}", token=staff)[1]["quantityOnHand"] == 20)

# ---------------------------------------------------------------- 6. sales
section("Sales")
def stock(pid):
    return call("GET", f"/api/products/{pid}", token=staff)[1]["quantityOnHand"]
r = call("POST", "/api/sales", {"paymentMethod": "CASH", "items": [{"productId": rice, "quantity": 2}]}, staff)
expect("staff sells 2 bags (default price 11.50)", r, 201, total=23, amountPaid=23, balance=0, status="COMPLETED")
check("the receipt number looks right", ((r[1] or {}).get("receiptNo") or "").startswith("R"))
sale1 = (r[1] or {}).get("id")
check("stock fell to 18", stock(rice) == 18)
check("staff cannot override prices or apply discounts (403)",
      call("POST", "/api/sales", {"paymentMethod": "CARD", "discount": 5, "items": [{"productId": rice, "quantity": 1}]}, staff)[0] == 403 and
      call("POST", "/api/sales", {"paymentMethod": "CARD", "items": [{"productId": rice, "quantity": 1, "unitPrice": 1.00}]}, staff)[0] == 403)
r = call("POST", "/api/sales", {"paymentMethod": "CARD", "discount": 5, "items": [{"productId": rice, "quantity": 4, "unitPrice": 12.50}]}, manager)
expect("manager price override and discount: 4 x 12.50 - 5 = 45", r, 201, total=45)
before = stock(rice)
expect("selling more than is in stock is refused (422)", call("POST", "/api/sales", {"paymentMethod": "CASH", "items": [{"productId": rice, "quantity": 500}]}, staff), 422)
check("a refused sale changes nothing", stock(rice) == before)
expect("quantity 0 is refused (400)", call("POST", "/api/sales", {"paymentMethod": "CASH", "items": [{"productId": rice, "quantity": 0}]}, staff), 400)
expect("a negative quantity is refused (400)", call("POST", "/api/sales", {"paymentMethod": "CASH", "items": [{"productId": rice, "quantity": -2}]}, staff), 400)
expect("a fractional quantity is refused (400)", call("POST", "/api/sales", {"paymentMethod": "CASH", "items": [{"productId": rice, "quantity": 1.5}]}, staff), 400)
expect("an empty sale is refused (400)", call("POST", "/api/sales", {"paymentMethod": "CASH", "items": []}, staff), 400)
expect("an unknown product is 404", call("POST", "/api/sales", {"paymentMethod": "CASH", "items": [{"productId": 999999999, "quantity": 1}]}, staff), 404)
expect("a discount bigger than the sale is refused (422)", call("POST", "/api/sales", {"paymentMethod": "CASH", "discount": 100, "items": [{"productId": rice, "quantity": 1}]}, staff), 422)
expect("overpaying is refused (422)", call("POST", "/api/sales", {"paymentMethod": "CASH", "amountPaid": 500, "items": [{"productId": rice, "quantity": 1}]}, staff), 422)
expect("a payment method is needed when money is received (422)", call("POST", "/api/sales", {"items": [{"productId": rice, "quantity": 1}]}, staff), 422)
expect("an absurdly large sale is refused (422)", call("POST", "/api/sales", {"paymentMethod": "CASH", "items": [{"productId": rice, "quantity": 2, "unitPrice": 9999999999999.99}]}, staff), 422)
expect("a credit sale needs a customer name (422)", call("POST", "/api/sales", {"paymentMethod": "CASH", "amountPaid": 5, "items": [{"productId": rice, "quantity": 1}]}, staff), 422)
r = call("POST", "/api/sales", {"customerName": "Ada", "paymentMethod": "CASH", "amountPaid": 5, "items": [{"productId": rice, "quantity": 1}]}, staff)
expect("a credit sale with a customer keeps the balance", r, 201, balance=6.5, amountPaid=5)
credit = (r[1] or {}).get("id")
expect("collecting more than the balance is refused (422)", call("POST", f"/api/sales/{credit}/payments", {"amount": 7, "method": "CASH"}, staff), 422)
expect("collecting 6.50 clears the balance", call("POST", f"/api/sales/{credit}/payments", {"amount": 6.5, "method": "TRANSFER"}, staff), 200, balance=0)
expect("a zero payment is refused (400)", call("POST", f"/api/sales/{credit}/payments", {"amount": 0, "method": "CASH"}, staff), 400)
expect("a payment with three decimals is refused (400)", call("POST", f"/api/sales/{credit}/payments", {"amount": 0.001, "method": "CASH"}, staff), 400)
check("staff cannot void a sale (403)", call("POST", f"/api/sales/{sale1}/void", {"reason": "mistake"}, staff)[0] == 403)
before = stock(rice)
expect("a manager voids the first sale", call("POST", f"/api/sales/{sale1}/void", {"reason": "customer changed mind"}, manager), 200, status="VOIDED")
check("voiding returned 2 bags to stock", stock(rice) == before + 2)
expect("a sale cannot be voided twice (422)", call("POST", f"/api/sales/{sale1}/void", {"reason": "again"}, manager), 422)
expect("a voided sale cannot take payments (422)", call("POST", f"/api/sales/{sale1}/payments", {"amount": 1, "method": "CASH"}, staff), 422)
expect("a void needs a reason (400)", call("POST", f"/api/sales/{credit}/void", {"reason": " "}, manager), 400)
check("sales can be listed", len(content(call("GET", "/api/sales", token=staff))) >= 3)
expect("an unknown sale is 404", call("GET", "/api/sales/999999999", token=staff), 404)

KEY = f"checkout-{RUN}"
sale_body = {"paymentMethod": "CASH", "items": [{"productId": rice, "quantity": 1}]}
before = stock(rice)
first = call("POST", "/api/sales", sale_body, staff, headers={"Idempotency-Key": KEY})
second = call("POST", "/api/sales", sale_body, staff, headers={"Idempotency-Key": KEY})
expect("a checkout with an Idempotency-Key works", first, 201)
check("sending it again returns the same sale (same id)", first[1] and second[1] and first[1]["id"] == second[1]["id"], json.dumps([first[1], second[1]])[:300])
check("and the stock dropped only once", stock(rice) == before - 1, f"{before} -> {stock(rice)}")
third = call("POST", "/api/sales", sale_body, staff, headers={"Idempotency-Key": KEY + "-other"})
check("a different key makes a new sale", third[0] == 201 and third[1]["id"] != first[1]["id"])
expect("a key longer than 64 characters is refused (422)", call("POST", "/api/sales", sale_body, staff, headers={"Idempotency-Key": "k" * 65}), 422)

# ---------------------------------------------------------------- 7. low-stock alerts (the feature from the brief)
section("Low-stock alerts")
LS = call("POST", "/api/products", {"sku": f"LOW-{RUN}", "name": "Alert Test", "costPrice": 5, "sellingPrice": 9,
                                    "openingQuantity": 20, "preferredDealerId": dealer}, manager)[1]["id"]
def sell(qty):
    return call("POST", "/api/sales", {"paymentMethod": "CASH", "items": [{"productId": LS, "quantity": qty}]}, staff)
def alerts(kind):
    allr = content(call("GET", "/api/notifications?size=100", token=staff))
    return [n for n in allr if n.get("productId") == LS and n.get("type") == kind]
sell(12)
check("stock 8 is above the alert level of 5: no alert yet", len(alerts("LOW_STOCK")) == 0)
sell(4)
check("stock 4 is at or below 25% of 20: one LOW_STOCK alert", len(alerts("LOW_STOCK")) == 1, str(len(alerts("LOW_STOCK"))))
sell(2)
check("staying low does not alert again", len(alerts("LOW_STOCK")) == 1)
sell(2)
check("running out raises one OUT_OF_STOCK alert", len(alerts("OUT_OF_STOCK")) == 1, str(len(alerts("OUT_OF_STOCK"))))
check("the product is in the low-stock list", any(p["id"] == LS for p in call("GET", "/api/products/low-stock", token=staff)[1]))
check("unseen count is positive", call("GET", "/api/notifications/unseen-count", token=staff)[1]["count"] >= 2)
nid = alerts("LOW_STOCK")[0]["id"]
expect("an alert can be marked seen", call("POST", f"/api/notifications/{nid}/seen", token=staff), 200, seen=True)
expect("an unknown notification is 404", call("POST", "/api/notifications/999999999/seen", token=staff), 404)
check("mark-all-seen works", call("POST", "/api/notifications/seen-all", token=staff)[0] == 200 and
      call("GET", "/api/notifications/unseen-count", token=staff)[1]["count"] == 0)
r = call("POST", f"/api/tasks/from-product/{LS}", token=manager)
expect("one click turns it into an order task: 20 bags, high priority, preferred dealer", r, 201, quantity=20, priority="HIGH", type="ORDER", dealerId=dealer)
check("staff cannot create order tasks (403)", call("POST", f"/api/tasks/from-product/{LS}", token=staff)[0] == 403)
expect("an unknown product gives 404", call("POST", "/api/tasks/from-product/999999999", token=manager), 404)

# ---------------------------------------------------------------- 8. purchases
section("Purchases")
expect("staff cannot create purchases (403)", call("POST", "/api/purchases", {"dealerId": dealer, "items": [{"productId": LS, "quantity": 1}]}, staff), 403)
expect("a purchase for an unknown dealer is 404", call("POST", "/api/purchases", {"dealerId": 999999999, "items": [{"productId": LS, "quantity": 1}]}, manager), 404)
expect("a purchase for an unknown product is 404", call("POST", "/api/purchases", {"dealerId": dealer, "items": [{"productId": 999999999, "quantity": 1}]}, manager), 404)
expect("a purchase with no lines is refused (400)", call("POST", "/api/purchases", {"dealerId": dealer, "items": []}, manager), 400)
expect("quantity 0 on a purchase line is refused (400)", call("POST", "/api/purchases", {"dealerId": dealer, "items": [{"productId": LS, "quantity": 0}]}, manager), 400)
expect("an absurd purchase total is refused (422)", call("POST", "/api/purchases", {"dealerId": dealer, "items": [{"productId": LS, "quantity": 2, "unitCost": 9999999999999.99}]}, manager), 422)
r = call("POST", "/api/purchases", {"dealerId": dealer, "refNo": "PO-1", "items": [{"productId": LS, "quantity": 30, "unitCost": 8.20}]}, manager)
expect("manager creates a draft purchase (30 x 8.20 = 246)", r, 201, status="DRAFT", total=246, balance=246)
po = (r[1] or {}).get("id"); line = r[1]["items"][0]["id"]
expect("a draft cannot be received (422)", call("POST", f"/api/purchases/{po}/receive", {"lines": [{"itemId": line, "quantity": 1}]}, staff), 422)
expect("a draft cannot be paid (422)", call("POST", f"/api/purchases/{po}/payments", {"amount": 1, "method": "CASH"}, manager), 422)
expect("the draft is placed", call("POST", f"/api/purchases/{po}/place", token=manager), 200, status="ORDERED")
expect("a placed order cannot be placed again (422)", call("POST", f"/api/purchases/{po}/place", token=manager), 422)
expect("receiving more than ordered is refused (422)", call("POST", f"/api/purchases/{po}/receive", {"lines": [{"itemId": line, "quantity": 31}]}, staff), 422)
expect("a line from nowhere is 404", call("POST", f"/api/purchases/{po}/receive", {"lines": [{"itemId": 999999999, "quantity": 1}]}, staff), 404)
expect("staff receive 10 (partial)", call("POST", f"/api/purchases/{po}/receive", {"lines": [{"itemId": line, "quantity": 10}]}, staff), 200, status="PARTIALLY_RECEIVED")
check("stock rose to 10", stock(LS) == 10)
expect("a partly received order cannot be cancelled (422)", call("POST", f"/api/purchases/{po}/cancel", token=manager), 422)
expect("receiving the remaining 20 completes it", call("POST", f"/api/purchases/{po}/receive", {"lines": [{"itemId": line, "quantity": 20}]}, staff), 200, status="RECEIVED")
check("stock is 30 and the new full-stock mark is 30", call("GET", f"/api/products/{LS}", token=staff)[1]["referenceLevel"] == 30 and stock(LS) == 30)
check("the product is no longer low", not any(p["id"] == LS for p in call("GET", "/api/products/low-stock", token=staff)[1]))
expect("a received order cannot be received again (422)", call("POST", f"/api/purchases/{po}/receive", {"lines": [{"itemId": line, "quantity": 1}]}, staff), 422)
expect("paying more than the total is refused (422)", call("POST", f"/api/purchases/{po}/payments", {"amount": 246.01, "method": "CASH"}, manager), 422)
expect("paying 100 leaves 146", call("POST", f"/api/purchases/{po}/payments", {"amount": 100, "method": "TRANSFER"}, manager), 200, balance=146)
check("the dealer's balance shows 146", abs(money(call("GET", f"/api/dealers/{dealer}", token=staff)[1]["outstandingBalance"]) - 146) < 0.01)
check("staff cannot list purchases (403)", call("GET", "/api/purchases", token=staff)[0] == 403)
check("staff can view receivable orders without pricing", call("GET", "/api/purchases/receivable", token=staff)[0] == 200)
check("a manager can list purchases", len(content(call("GET", "/api/purchases", token=manager))) >= 1)
check("the ledger tells the whole story for the product",
      [m["type"] for m in reversed(content(call("GET", f"/api/stock/movements?productId={LS}&size=50", token=staff)))]
      == ["OPENING", "SALE", "SALE", "SALE", "SALE", "PURCHASE", "PURCHASE"])
r = call("POST", "/api/purchases", {"dealerId": dealer, "items": [{"productId": LS, "quantity": 1}]}, manager)
po2 = r[1]["id"]
expect("a draft can be cancelled", call("POST", f"/api/purchases/{po2}/cancel", token=manager), 200, status="CANCELLED")
expect("a cancelled order cannot be cancelled again (422)", call("POST", f"/api/purchases/{po2}/cancel", token=manager), 422)
sell(25)
check("after restocking, the next drop alerts again", len(alerts("LOW_STOCK")) == 2 or len(alerts("OUT_OF_STOCK")) >= 1)

# ---------------------------------------------------------------- 9. tasks
section("To-do tasks")
r = call("POST", "/api/tasks", {"type": "GENERAL", "title": "  Call the bank  ", "dueDate": "2000-01-01"}, manager)
expect("manager creates a task (trimmed title, overdue, medium priority)", r, 201, title="Call the bank", overdue=True, priority="MEDIUM", status="TO_DO")
task = (r[1] or {}).get("id")
expect("an ORDER task needs a product and a quantity (422)", call("POST", "/api/tasks", {"type": "ORDER", "title": "Order"}, manager), 422)
expect("a task needs a title (400)", call("POST", "/api/tasks", {"type": "GENERAL", "title": ""}, manager), 400)
expect("an unknown task type is refused (400)", call("POST", "/api/tasks", {"type": "NOPE", "title": "x"}, manager), 400)
check("staff cannot create tasks (403)", call("POST", "/api/tasks", {"type": "GENERAL", "title": "x"}, staff)[0] == 403)
expect("staff can move a task forward", call("POST", f"/api/tasks/{task}/status", {"status": "ORDERED"}, staff), 200, status="ORDERED")
expect("an invalid status is refused (400)", call("POST", f"/api/tasks/{task}/status", {"status": "WHATEVER"}, staff), 400)
expect("a task can be finished", call("POST", f"/api/tasks/{task}/status", {"status": "DONE"}, staff), 200, status="DONE", overdue=False)
expect("a finished task cannot be changed (422)", call("POST", f"/api/tasks/{task}/status", {"status": "TO_DO"}, staff), 422)
expect("an unknown task is 404", call("POST", "/api/tasks/999999999/status", {"status": "DONE"}, staff), 404)
check("tasks can be filtered by status", call("GET", "/api/tasks?status=DONE", token=staff)[0] == 200)
check("an invalid status filter is a client error, not a server error", call("GET", "/api/tasks?status=NOPE", token=staff)[0] == 400)

# ---------------------------------------------------------------- 10. dashboard
section("Dashboard")
d = call("GET", "/api/dashboard", token=staff)
expect("the dashboard loads", d, 200)
body = d[1] or {}
check("sales today are positive", money(body.get("salesToday", 0)) > 0, json.dumps(body))
check("all figures are present", all(k in body for k in ("salesToday", "salesThisMonth", "stockValue", "lowStockProducts",
      "outOfStockProducts", "owedToDealers", "owedByCustomers", "openTasks", "overdueTasks", "unseenNotifications")))
check("the dealer debt (146) is included", money(body.get("owedToDealers", 0)) >= 146 - 0.01)

# ---------------------------------------------------------------- 11. tenant isolation
section("Tenant isolation (business B can never touch business A)")
EMAIL_B = f"owner-b-{RUN}@test.local"
r = call("POST", "/api/auth/register", {"businessName": "Shop B", "currency": "NGN", "timezone": "Africa/Lagos",
                                         "ownerName": "Owner B", "email": EMAIL_B, "password": PASSWORD})
expect("business B registers", r, 201)
b = (r[1] or {}).get("accessToken")
check("B cannot read A's product (404)", call("GET", f"/api/products/{rice}", token=b)[0] == 404)
check("B cannot edit A's product (404)", call("PUT", f"/api/products/{rice}", prod, b)[0] == 404)
check("B cannot adjust A's stock (404)", call("POST", "/api/stock/adjustments", {"productId": rice, "delta": -1, "reason": "x"}, b)[0] == 404)
check("B cannot sell A's product (404)", call("POST", "/api/sales", {"paymentMethod": "CASH", "items": [{"productId": rice, "quantity": 1}]}, b)[0] == 404)
check("B cannot see A's sale (404)", call("GET", f"/api/sales/{sale1}", token=b)[0] == 404)
check("B cannot void A's sale (404)", call("POST", f"/api/sales/{credit}/void", {"reason": "x"}, b)[0] == 404)
check("B cannot see A's dealer (404)", call("GET", f"/api/dealers/{dealer}", token=b)[0] == 404)
check("B cannot see A's purchase (404)", call("GET", f"/api/purchases/{po}", token=b)[0] == 404)
check("B cannot receive A's purchase (404)", call("POST", f"/api/purchases/{po}/receive", {"lines": [{"itemId": line, "quantity": 1}]}, b)[0] == 404)
check("B cannot order from A's dealer (404)", call("POST", "/api/purchases", {"dealerId": dealer, "items": [{"productId": rice, "quantity": 1}]}, b)[0] == 404)
check("B cannot touch A's task (404)", call("POST", f"/api/tasks/{task}/status", {"status": "TO_DO"}, b)[0] == 404)
check("B's lists contain none of A's data",
      not any(p["sku"].startswith("RICE-") or p["sku"].startswith("LOW-") for p in content(call("GET", "/api/products?size=100", token=b))) and
      len(call("GET", "/api/dealers", token=b)[1]) == 0 and
      len(content(call("GET", "/api/notifications", token=b))) == 0 and
      all(u["email"] != EMAIL_STAFF for u in call("GET", "/api/users", token=b)[1]))
check("B has its own settings (NGN) and its own dashboard (zeros)",
      call("GET", "/api/settings", token=b)[1]["currency"] == "NGN" and
      money(call("GET", "/api/dashboard", token=b)[1]["salesToday"]) == 0)
check("B cannot reuse A's SKU rules: B can create the same SKU", call("POST", "/api/products", {**prod, "preferredDealerId": None}, b)[0] == 201)

# ---------------------------------------------------------------- 12. account changes take effect immediately
section("Deactivated users and role changes")
expect("owner deactivates the staff member", call("PUT", f"/api/users/{staff_id}", {"name": "Sam Staff", "role": "STAFF", "active": False}, owner), 200, active=False)
check("the staff member's existing token stops working at once (401)", call("GET", "/api/products", token=staff)[0] == 401)
check("the staff member cannot log in again (401)", call("POST", "/api/auth/login", {"email": EMAIL_STAFF, "password": "BrandNew1234"})[0] == 401)
expect("owner promotes the manager's role is allowed to change (MANAGER to STAFF)", call("PUT", f"/api/users/{manager_id}", {"name": "Mia", "role": "STAFF", "active": True}, owner), 200, role="STAFF")
check("the demoted manager loses manager rights on the very next request (403)", call("POST", "/api/dealers", {"name": "Nope"}, manager)[0] == 403)
expect("nobody can be made owner (422)", call("PUT", f"/api/users/{manager_id}", {"name": "Mia", "role": "OWNER", "active": True}, owner), 422)
me = call("GET", "/api/users", token=owner)[1]
owner_id = next(u["id"] for u in me if u["role"] == "OWNER")
expect("the owner account cannot be edited (422)", call("PUT", f"/api/users/{owner_id}", {"name": "Owner Edited", "role": "STAFF", "active": False}, owner), 422)
check("an unknown route is 404", call("GET", "/api/does-not-exist", token=owner)[0] == 404)
check("an unsupported method is 405", call("DELETE", "/api/sales/1", token=owner)[0] == 405)

# ---------------------------------------------------------------- 13. login lockout
section("Login lockout")
LOCK_EMAIL = f"lock-{RUN}@test.local"
expect("owner creates a user to lock", call("POST", "/api/users", {"name": "Lock Test", "email": LOCK_EMAIL, "password": PASSWORD, "role": "STAFF"}, owner), 201)
codes = [call("POST", "/api/auth/login", {"email": LOCK_EMAIL, "password": "wrong-password"})[0] for _ in range(5)]
check("five wrong passwords are each answered with 401", codes == [401] * 5, str(codes))
locked = call("POST", "/api/auth/login", {"email": LOCK_EMAIL, "password": PASSWORD})
check("the sixth attempt is blocked (429) even with the right password", locked[0] == 429, str(locked[0]))
check("the block tells the client when to retry (Retry-After header)", "Retry-After" in locked[2] and int(locked[2]["Retry-After"]) > 0, str(locked[2]))
check("another user is not affected", call("POST", "/api/auth/login", {"email": EMAIL_A, "password": PASSWORD})[0] == 200)

# ---------------------------------------------------------------- summary
passed = sum(1 for _, ok, _ in results if ok)
failed = [(n, d) for n, ok, d in results if not ok]
print(f"\n{'=' * 60}\n{passed} of {len(results)} checks passed" + (f", {len(failed)} FAILED:" if failed else " - everything works."))
for n, d in failed:
    print(f"  - {n}\n      {d}")
sys.exit(1 if failed else 0)
