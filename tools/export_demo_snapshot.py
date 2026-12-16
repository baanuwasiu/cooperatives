"""Re-export the current cooperative backend data into this demo's snapshot.

Usage (from a checkout that still has the sibling `cmsmcs/backend` project):

    python tools/export_demo_snapshot.py

Set CMSMCS_BACKEND if the backend lives somewhere else. This is an optional
maintenance utility; it is not needed to run or deploy the demo.
"""

from __future__ import annotations

import json
import os
import re
import sys
import uuid
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlparse

BACKEND = Path(os.environ.get("CMSMCS_BACKEND", Path(__file__).resolve().parents[2] / "cmsmcs" / "backend"))
sys.path.insert(0, str(BACKEND))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "cmsmcs.settings")
import django

django.setup()

from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework.test import APIClient

from apps.feedback.models import Feedback, FeedbackReply, MarketSurveyResponse
from apps.journals.models import DividendPeriod
from apps.members.models import Member, UserRole

OUT = Path(__file__).resolve().parents[1] / "src" / "demo" / "snapshot.json"
OUT.parent.mkdir(parents=True, exist_ok=True)

TABLE_ROUTES = {
    "members": "members",
    "user_roles": "user-roles",
    "deduction_instructions": "deduction-instructions",
    "account_categories": "account-categories",
    "account_subcategories": "account-subcategories",
    "accounts": "accounts",
    "ledger_type_map": "ledger-type-maps",
    "app_settings": "app-settings",
    "member_opening_balances": "member-opening-balances",
    "journal_entries": "journal-entries",
    "journal_lines": "journal-lines",
    "requests": "requests",
    "loans": "loans",
    "loan_types": "loan-types",
    "loan_guarantors": "loan-guarantors",
    "payments": "payments",
    "products": "products",
    "suppliers": "suppliers",
    "sales": "sales",
    "sale_items": "sale-items",
    "recovery_batches": "recovery-batches",
    "recovery_lines": "recovery-lines",
    "recovery_unmatched": "recovery-unmatched",
    "banks": "banks",
    "activity_log": "activity-log",
}

User = get_user_model()
superadmin = User.objects.filter(username="0000", is_superuser=True).first() or User.objects.filter(is_superuser=True).first()
client = APIClient(HTTP_HOST="localhost")
client.force_authenticate(user=superadmin)


def get_json(path: str):
    response = client.get(path)
    return response.status_code, response.data


def fetch_paginated(path: str):
    rows = []
    next_url = path
    while next_url:
        response = client.get(next_url)
        if response.status_code != 200:
            raise RuntimeError(f"{next_url} -> {response.status_code}: {getattr(response, 'data', None)}")
        payload = response.data
        if isinstance(payload, dict) and "results" in payload:
            rows.extend(payload.get("results") or [])
            next_url = payload.get("next")
            if next_url and next_url.startswith("http"):
                parsed = urlparse(next_url)
                next_url = parsed.path + (("?" + parsed.query) if parsed.query else "")
        elif isinstance(payload, list):
            rows.extend(payload)
            break
        else:
            return payload
    return rows


def fetch_fixture(path: str):
    response = client.get(path)
    if response.status_code != 200:
        print(f"  skip {path}: {response.status_code}")
        return None
    return response.data


def transform(value):
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: transform(v) for k, v in value.items()}
    if isinstance(value, list):
        return [transform(v) for v in value]
    if isinstance(value, str):
        value = value.replace("http://127.0.0.1:8000/media/", "/media/")
        value = value.replace("http://localhost:8000/media/", "/media/")
        value = re.sub(r"https?://[^/\s]+/media/", "/media/", value)
        value = value.replace("cmsmcs.local", "cooperative.local")
        value = value.replace("CMSMCS", "Cooperative Limited")
        value = value.replace("CAC Muslim Staff Multipurpose Cooperative Society Ltd.", "Cooperative Limited")
        value = value.replace("CAC Muslim Staff Multipurpose Cooperative Society Ltd", "Cooperative Limited")
        value = value.replace("CAC Muslim Staff Multipurpose Cooperative Society Limited", "Cooperative Limited")
        value = value.replace("CAC Muslim Staff Ltd", "Cooperative Limited")
        value = value.replace("CAC MUSLIM STAFF MULTIPURPOSE CO-OPERATIVE SOCIETY LTD.", "COOPERATIVE LIMITED")
    return value


tables = {}
for table, route in TABLE_ROUTES.items():
    print("table", table)
    tables[table] = transform(fetch_paginated(f"/api/v1/{route}/?page_size=500"))

# Current demo users (exclude temporary test accounts).
users = []
for user in User.objects.all().order_by("username"):
    if user.username.startswith("temp-"):
        continue
    users.append(
        transform(
            {
                "id": user.pk,
                "username": user.username,
                "email": user.email or "",
                "first_name": user.first_name or "",
                "last_name": user.last_name or "",
                "is_staff": user.is_staff,
                "is_superuser": user.is_superuser,
                "groups": list(user.groups.values_list("name", flat=True)),
            }
        )
    )

# A few direct business reads that are not table lookups.
fixtures = {}
for path in [
    "/api/v1/ledgers/",
    "/api/v1/loan-types/",
    "/api/v1/loan-types/available/",
    "/api/v1/profit-rate-bands/",
    "/api/v1/dividends/",
    "/api/v1/recoveries/batches/",
    "/api/v1/recoveries/unmatched/",
    "/api/v1/reconciliations/",
    "/api/v1/shop/products/",
    "/api/v1/products/matchable-journals/",
    "/api/v1/software-billing/config/",
    "/api/v1/software-billing/summary/",
]:
    print("fixture", path)
    data = fetch_fixture(path)
    if data is not None:
        fixtures[path] = transform(data)

# The dividend page asks for an assessment on load. The first request uses
# profit=0 and receives a suggestion, then re-requests with that suggestion.
# Storing the completed assessment serves both calls correctly.
preview_path = "/api/v1/dividends/preview/"
preview = client.get(
    "/api/v1/dividends/preview/?start=2026-01-01&end=2026-12-16&profit=20200.00"
)
if preview.status_code == 200:
    fixtures[preview_path] = transform(preview.data)

# Per-record detail reads.
for model, prefix in [
    ("loans", "/api/v1/loans/"),
    ("dividends", "/api/v1/dividends/"),
    ("recoveries", "/api/v1/recoveries/batches/"),
]:
    if model == "loans":
        from apps.loans.models import Loan as Model
    elif model == "dividends":
        from apps.journals.models import DividendPeriod as Model
    else:
        from apps.recoveries.models import RecoveryBatch as Model
    for pk in Model.objects.values_list("id", flat=True):
        path = f"{prefix}{pk}/"
        data = fetch_fixture(path)
        if data is not None:
            fixtures[path] = transform(data)

for period in DividendPeriod.objects.values_list("id", flat=True):
    path = f"/api/v1/dividends/{period}/reversal-preview/"
    data = fetch_fixture(path)
    if data is not None:
        fixtures[path] = transform(data)

for member in Member.objects.all():
    path = f"/api/v1/members/{member.pk}/membership-exit/"
    data = fetch_fixture(path)
    if data is not None:
        fixtures[path] = transform(data)

# Public shop order tracking for existing direct purchases.
for req in tables.get("requests", []):
    if req.get("kind") != "DirectPurchase":
        continue
    payload = req.get("payload") or {}
    for code in {req.get("id"), req.get("reference"), payload.get("approvalNumber")}:
        if code:
            path = f"/api/v1/shop/orders/{code}/"
            data = fetch_fixture(path)
            if data is not None:
                fixtures[path] = transform(data)

# User-specific withdrawal history for member accounts.
for member in Member.objects.select_related("user_id").all():
    if not member.user_id:
        continue
    user_client = APIClient(HTTP_HOST="localhost")
    user_client.force_authenticate(user=member.user_id)
    response = user_client.get("/api/v1/requests/withdrawal-history/")
    if response.status_code == 200:
        fixtures[f"__user__{member.user_id_id}:/api/v1/requests/withdrawal-history/"] = transform(response.data)

# Feedback/survey local state. Keep these separate from tables because the demo's
# feedback API is implemented as a small in-browser service.
feedback_rows = []
for row in Feedback.objects.select_related("submitter", "member").prefetch_related("replies").all():
    feedback_rows.append(
        {
            "id": str(row.pk),
            "category": row.category,
            "subject": row.subject,
            "message": row.message,
            "page_path": row.page_path,
            "portal": row.portal,
            "status": row.status,
            "cooperative_name": row.cooperative_name,
            "submitter_name": row.submitter_name,
            "submitter_email": row.submitter_email,
            "submitter_staff_id": row.submitter_staff_id,
            "created_at": row.created_at.isoformat(),
            "updated_at": row.updated_at.isoformat(),
            "replies": [
                {
                    "id": str(reply.pk),
                    "body": reply.body,
                    "is_internal": reply.is_internal,
                    "author_name": reply.author_name,
                    "created_at": reply.created_at.isoformat(),
                }
                for reply in row.replies.all()
            ],
        }
    )

survey_rows = []
for row in MarketSurveyResponse.objects.prefetch_related("items").all():
    survey_rows.append(
        {
            "id": str(row.pk),
            "member_name": row.member_name,
            "staff_id": row.staff_id,
            "location": row.location,
            "is_abuja": row.is_abuja,
            "cooperative_name": row.cooperative_name,
            "would_buy": row.would_buy,
            "would_buy_display": row.get_would_buy_display(),
            "comment": row.comment,
            "items": [item.item_name for item in row.items.all()],
            "created_at": row.created_at.isoformat(),
            "updated_at": row.updated_at.isoformat(),
        }
    )

# Branding changes.
for setting in tables.get("app_settings", []):
    setting["organisation_name"] = "Cooperative Limited"
    setting["organisation_full_name"] = "Cooperative Limited"
    setting["admin_email"] = "admin@cooperative.example"
    setting["sales_email"] = "sales@cooperative.example"
    setting["loans_email"] = "loans@cooperative.example"
    setting["receiving_account_name"] = "Cooperative Limited"

snapshot = {
    "version": 1,
    "exported_at": date.today().isoformat(),
    "cooperative_name": "Cooperative Limited",
    "demo_password": "demo",
    "users": users,
    "tables": transform(tables),
    "fixtures": transform(fixtures),
    "feedback": transform(feedback_rows),
    "market_survey_responses": transform(survey_rows),
}

OUT.write_text(json.dumps(snapshot, indent=2, ensure_ascii=False), encoding="utf-8")
print("wrote", OUT, OUT.stat().st_size, "bytes")
