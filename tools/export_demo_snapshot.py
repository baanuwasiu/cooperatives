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
        value = value.replace("cmsmcs.local", "cooperative.ng")
        value = value.replace("TRF-Demo", "TRF-20261129-0417")
        value = value.replace("TRSFAKE", "TRF-20261128-0093")
        value = value.replace("TESTREF", "COOP-REG-2026")
        value = value.replace("TEST-Receipt", "COOP-REG-1234")
        value = value.replace("Reason: Testing", "Reason: Incomplete application")
        value = value.replace("Reason: TEsting", "Reason: Incomplete application")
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
            "vendor_status": row.vendor_status,
            "vendor_status_display": row.get_vendor_status_display(),
            "vendor_offer": row.vendor_offer,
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
    setting["admin_email"] = "admin@cooperative.ng"
    setting["sales_email"] = "sales@cooperative.ng"
    setting["loans_email"] = "loans@cooperative.ng"
    setting["receiving_account_name"] = "Cooperative Limited"

# A pending application for the admin registration queue, and a seeded member
# awaiting reactivation. These are demo-only test profiles injected after export.
timestamp = datetime.now().astimezone().replace(microsecond=0).isoformat()
used_staff_ids = {str(member.get("staff_id")) for member in tables["members"]}
used_staff_ids.update(
    str((request.get("payload") or {}).get("staffId") or "")
    for request in tables["requests"]
)


def next_staff_id(preferred: str) -> str:
    if preferred not in used_staff_ids:
        used_staff_ids.add(preferred)
        return preferred
    for candidate in range(9000, 10000):
        value = str(candidate)
        if value not in used_staff_ids:
            used_staff_ids.add(value)
            return value
    raise RuntimeError("No unused four-digit Staff ID available for demo profiles")


def next_reference(kind: str, prefix: str) -> str:
    year = date.today().year
    start = f"{prefix}-{year}-"
    numbers = []
    for request in tables["requests"]:
        if request.get("kind") != kind:
            continue
        reference = str(request.get("reference") or "")
        if not reference.startswith(start):
            continue
        try:
            numbers.append(int(reference[len(start):]))
        except ValueError:
            continue
    return f"{start}{(max(numbers) if numbers else 0) + 1:06d}"


migrated_staff_id = next_staff_id("3101")
new_applicant_staff_id = next_staff_id("3102")
migrated_user_id = max(int(user["id"]) for user in users) + 1
migrated_member_id = str(uuid.uuid5(uuid.NAMESPACE_URL, "cooperative.ng/member/3101"))

users.append(
    {
        "id": migrated_user_id,
        "username": f"{migrated_staff_id}@cooperative.ng",
        "email": f"{migrated_staff_id}@cooperative.ng",
        "first_name": "",
        "last_name": "",
        "is_staff": False,
        "is_superuser": False,
        "groups": ["member"],
        "password": uuid.uuid4().hex + "!9",
    }
)

tables["user_roles"].append(
    {
        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, "cooperative.ng/role/3101/member")),
        "username": f"{migrated_staff_id}@cooperative.ng",
        "user_email": f"{migrated_staff_id}@cooperative.ng",
        "user_first_name": "",
        "user_last_name": "",
        "expires_at": None,
        "granted_at": timestamp,
        "role": "member",
        "user_id": migrated_user_id,
    }
)

member_template = next(
    (member for member in tables["members"] if str(member.get("staff_id")) == "1111"),
    tables["members"][0],
)
migrated_member = {
    **member_template,
    "id": migrated_member_id,
    "staff_id": migrated_staff_id,
    "surname": "Adewale",
    "other_names": "Samuel",
    "email": "samuel.adewale@gmail.com",
    "phone": "08034567892",
    "phone_e164": "08034567892",
    "gender": "Male",
    "location": "Oyo",
    "status": "Migrated",
    "is_seeded": True,
    "user_id": migrated_user_id,
    "monthly_savings": "15000.00",
    "target_savings_date": "2027-12-31",
    "target_savings_tranche1": "5000.00",
    "target_savings_tranche2": "0.00",
    "photo_url": None,
    "claim_failed_attempts": 0,
    "claim_locked_until": None,
    "profile_completed_at": None,
    "next_of_kin_name": "Ada Adewale",
    "next_of_kin_relationship": "Spouse",
    "next_of_kin_phone": "08034567893",
    "notes": "Brought forward from the previous system; awaiting first-login reactivation.",
    "created_at": timestamp,
    "date_joined": timestamp,
    "updated_at": timestamp,
}
tables["members"].append(migrated_member)

for ledger_type, label, opening in [
    ("regular_loans", "Regular Loans", 0),
    ("special_loans", "Special Loans", 0),
    ("ram_loans", "Ram Loans", 0),
    ("credit_sales", "Credit Purchase", 0),
    ("monthly_savings", "Monthly Savings", 150000),
    ("target_savings", "Target Savings", 40000),
]:
    account_template = next(
        (
            account
            for account in tables["accounts"]
            if account.get("linked_ledger_type") == ledger_type and account.get("member_id")
        ),
        None,
    )
    if account_template is None:
        continue
    tables["accounts"].append(
        {
            **account_template,
            "id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"cooperative.ng/account/3101/{ledger_type}")),
            "code": f"{str(account_template['code'])[:3]}{migrated_staff_id}",
            "name": f"Samuel Adewale \u2014 {label}",
            "opening_balance": f"{opening:.2f}",
            "member_id": migrated_member_id,
            "created_at": timestamp,
            "updated_at": timestamp,
        }
    )

tables["requests"].insert(
    0,
    {
        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, "cooperative.ng/request/pending-registration")),
        "payment_status": None,
        "payment_no": None,
        "amount": None,
        "created_at": timestamp,
        "kind": "Registration",
        "payload": {
            "staffId": new_applicant_staff_id,
            "fullName": "Daniel Okafor",
            "surname": "Okafor",
            "otherNames": "Daniel",
            "email": "daniel.okafor@gmail.com",
            "loginEmail": f"{new_applicant_staff_id}@cooperative.ng",
            "password": "Member2026",
            "phone": "08034567890",
            "gender": "Male",
            "location": "Ibadan",
            "imageUrl": "/media/uploads/member-photos/2026/11/f86ac8584f3648998a392b0060628883.jpg",
            "savingsTranche": {
                "tranche1": {"enabled": True, "amount": 25000},
                "tranche2": {"enabled": False, "amount": 0},
                "targetSavings": {
                    "enabled": True,
                    "targetDate": "2027-12-31",
                    "tranche1Amount": 5000,
                    "tranche2Amount": 0,
                },
            },
            "nextOfKin": {
                "name": "Ngozi Okafor",
                "relationship": "Spouse",
                "phone": "08034567891",
                "email": "",
            },
            "membershipFeePaid": True,
            "paymentReference": f"COOP-{new_applicant_staff_id}",
        },
        "reference": next_reference("Registration", "REG"),
        "reviewed_at": None,
        "reviewer_notes": None,
        "status": "Pending",
        "updated_at": timestamp,
        "member_id": None,
        "reviewed_by": None,
        "submitted_by": None,
    },
)

snapshot = {
    "version": 3,
    "exported_at": date.today().isoformat(),
    "cooperative_name": "Cooperative Limited",
    "users": users,
    "tables": transform(tables),
    "fixtures": transform(fixtures),
    "feedback": transform(feedback_rows),
    "market_survey_responses": transform(survey_rows),
}

OUT.write_text(json.dumps(snapshot, indent=2, ensure_ascii=False), encoding="utf-8")
print("wrote", OUT, OUT.stat().st_size, "bytes")
