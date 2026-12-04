import frappe
from frappe.utils import flt, getdate, today


def _default_company():
    return (
        frappe.defaults.get_user_default("Company")
        or frappe.db.get_single_value("Global Defaults", "default_company")
        or frappe.db.get_value("Company", {}, "name")
    )


def _allowed_companies():
    if frappe.session.user == "Administrator":
        return frappe.get_all("Company", pluck="name", order_by="name")
    restricted = frappe.permissions.get_user_permissions(frappe.session.user).get("Company") or []
    allowed = {d.get("doc") for d in restricted}
    companies = frappe.get_all("Company", pluck="name", order_by="name")
    return [name for name in companies if not allowed or name in allowed]


def _cost_center_code(name):
    return name.split(" - ")[0] if name else ""


@frappe.whitelist()
def get_project_data(from_date=None, to_date=None, company=None):
    today_date = getdate(today())
    from_date = getdate(from_date) if from_date else getdate(f"{today_date.year}-01-01")
    to_date = getdate(to_date) if to_date else today_date
    if from_date > to_date:
        from_date, to_date = to_date, from_date
    companies = _allowed_companies()
    if company == "__all":
        selected_companies = companies
    else:
        company = company or _default_company()
        if company not in companies:
            frappe.throw("You do not have access to this company.", frappe.PermissionError)
        selected_companies = [company]

    params = {"from_date": from_date, "to_date": to_date}
    conditions = [
        "gle.is_cancelled = 0",
        "gle.posting_date BETWEEN %(from_date)s AND %(to_date)s",
        "acc.root_type IN ('Income', 'Expense')",
    ]
    conditions.append("gle.company IN %(companies)s")
    params["companies"] = tuple(selected_companies)

    gl_entries = frappe.db.sql(
        f"""
        SELECT gle.project, gle.cost_center, gle.account,
               acc.account_name, acc.account_number, acc.parent_account,
               acc.root_type, SUM(gle.debit) AS debit,
               SUM(gle.credit) AS credit
        FROM `tabGL Entry` gle
        INNER JOIN `tabAccount` acc ON acc.name = gle.account
        WHERE {' AND '.join(conditions)}
        GROUP BY gle.project, gle.cost_center, gle.account, acc.account_name,
                 acc.account_number, acc.parent_account, acc.root_type
        """,
        params,
        as_dict=True,
    )

    project_codes = {entry.project for entry in gl_entries if entry.project}
    projects = {}
    if project_codes:
        records = frappe.get_all(
            "Project",
            filters={"name": ["in", list(project_codes)]},
            fields=["name", "project_name", "customer", "cost_center"],
        )
        project_cc_activity = {}
        for entry in gl_entries:
            if entry.project and entry.cost_center:
                by_cc = project_cc_activity.setdefault(entry.project, {})
                activity = abs(flt(entry.debit)) + abs(flt(entry.credit))
                by_cc[entry.cost_center] = by_cc.get(entry.cost_center, 0) + activity

        for project in records:
            full_cc = project.cost_center
            if not full_cc and project_cc_activity.get(project.name):
                full_cc = max(project_cc_activity[project.name], key=project_cc_activity[project.name].get)
            projects[project.name] = {
                "name": project.project_name or project.name,
                "customer": (
                    frappe.db.get_value("Customer", project.customer, "customer_name") or project.customer
                    if project.customer
                    else ""
                ),
                "cost_center": _cost_center_code(full_cc),
            }

    cost_centers = {
        _cost_center_code(entry.cost_center): entry.cost_center
        for entry in gl_entries
        if entry.cost_center
    }
    entries = []
    for entry in gl_entries:
        amount = (
            flt(entry.credit) - flt(entry.debit)
            if entry.root_type == "Income"
            else flt(entry.debit) - flt(entry.credit)
        )
        if abs(amount) < 0.005:
            continue
        project = projects.get(entry.project, {})
        entries.append(
            {
                "project": entry.project or "",
                "type": "income" if entry.root_type == "Income" else "expense",
                "category": entry.account_name or entry.account,
                "account": entry.account,
                "account_number": entry.account_number or "",
                "parent_account": entry.parent_account or "",
                "amount": amount,
                "customer": project.get("customer", ""),
                "cost_center": project.get("cost_center") or _cost_center_code(entry.cost_center),
            }
        )

    currency = frappe.get_cached_value("Company", selected_companies[0], "default_currency") if len(selected_companies) == 1 else None
    return {
        "projects": projects,
        "cost_centers": cost_centers,
        "entries": entries,
        "currency": currency or "QAR",
        "from_date": str(from_date),
        "to_date": str(to_date),
    }


def _get_aging_data(as_of=None, company=None, account_type="Receivable"):
    from erpnext.accounts.report.accounts_receivable.accounts_receivable import ReceivablePayableReport

    companies = _allowed_companies()
    if company == "__all":
        combined = []
        currencies = set()
        for company_name in companies:
            result = _get_aging_data(as_of, company_name, account_type)
            currencies.add(result["currency"])
            combined.extend(result["rows"])
        return {"as_of": str(getdate(as_of or today())), "currency": currencies.pop() if len(currencies) == 1 else "", "company": "__all", "rows": combined}
    company = company or _default_company()
    if company not in companies:
        frappe.throw("You do not have access to this company.", frappe.PermissionError)
    report_date = getdate(as_of or today())
    filters = frappe._dict(
        {
            "company": company,
            "report_date": report_date,
            "ageing_based_on": "Due Date",
            "range": "30, 60, 90, 120",
            "based_on_payment_terms": 0,
            "ignore_accounts": 1,
            "show_future_payments": 0,
            "show_delivery_notes": 0,
            "show_sales_person": 0,
            "show_remarks": 0,
            "for_revaluation_journals": 0,
            "in_party_currency": 0,
        }
    )
    party_type = "Supplier" if account_type == "Payable" else "Customer"
    settings = "Buying Settings" if party_type == "Supplier" else "Selling Settings"
    naming_field = "supp_master_name" if party_type == "Supplier" else "cust_master_name"
    report = ReceivablePayableReport(filters)
    try:
        _, data, _, _, _, _ = report.run(
            {"account_type": account_type, "naming_by": [settings, naming_field]}
        )
    except Exception as exc:
        frappe.throw(f"Error loading standard {account_type.lower()} report: {exc}")

    rows = []
    for row in data:
        if row.get("bold"):
            continue
        outstanding = flt(row.outstanding)
        if abs(outstanding) < 0.005:
            continue
        due_date = row.due_date or row.posting_date
        age = (report_date - getdate(due_date)).days if due_date else 0
        buckets = [0.0] * 5
        not_due = 0.0
        if age < 0:
            not_due = outstanding
        else:
            for index in range(1, 6):
                amount = flt(row.get(f"range{index}"))
                if amount:
                    buckets[index - 1] = amount
                    break
            else:
                bucket_index = 0 if age <= 30 else 1 if age <= 60 else 2 if age <= 90 else 3 if age <= 120 else 4
                buckets[bucket_index] = outstanding

        party_name = frappe.db.get_value(party_type, row.party, f"{party_type.lower()}_name") or row.party
        invoiced = flt(row.invoiced)
        rows.append(
            {
                "posting_date": str(row.posting_date),
                "company": company,
                "party": party_name,
                "cost_center": row.cost_center or "",
                "voucher_type": row.voucher_type,
                "voucher_no": row.voucher_no,
                "due_date": str(row.due_date) if row.due_date else None,
                "invoiced": invoiced,
                "paid": invoiced - outstanding,
                "outstanding": outstanding,
                "age": age,
                "not_due": not_due,
                "buckets": buckets,
            }
        )

    currency = frappe.get_cached_value("Company", company, "default_currency") or "QAR"
    return {
        "as_of": str(report_date),
        "currency": currency,
        "company": company,
        "rows": rows,
    }


@frappe.whitelist()
def get_payables_data(as_of=None, company=None):
    return _get_aging_data(as_of, company, "Payable")


@frappe.whitelist()
def get_receivables_data(as_of=None, company=None):
    return _get_aging_data(as_of, company, "Receivable")


@frappe.whitelist()
def get_cash_bank_data(as_of=None, company=None):
    from hrmscustomization.hrmscustomization.api.mis_dashboard import _check_access

    _check_access()
    companies = _allowed_companies()
    if company == "__all":
        selected_companies = companies
    else:
        company = company or _default_company()
        if company not in companies:
            frappe.throw("You do not have access to this company.", frappe.PermissionError)
        selected_companies = [company]

    as_of = getdate(as_of or today())

    accounts = frappe.db.sql(
        """
        SELECT a.name AS account, a.account_name, a.account_type, a.company,
               a.parent_account, c.abbr AS currency,
               COALESCE(SUM(gle.debit - gle.credit), 0) AS balance
        FROM `tabAccount` a
        INNER JOIN `tabCompany` c ON c.name = a.company
        LEFT JOIN `tabGL Entry` gle ON gle.account = a.name
            AND gle.company = a.company AND gle.posting_date <= %(as_of)s
            AND gle.is_cancelled = 0
        WHERE a.company IN %(companies)s
            AND a.account_type IN ('Bank', 'Cash')
            AND a.is_group = 0
        GROUP BY a.name, a.account_name, a.account_type, a.company,
                 a.parent_account, c.abbr
        ORDER BY a.account_type, a.account_name
        """,
        {"companies": tuple(selected_companies), "as_of": as_of},
        as_dict=True,
    )

    current_date = getdate(today())
    upcoming = frappe.db.sql(
        """
        SELECT pe.name AS voucher_no, pe.company, pe.posting_date,
               pe.payment_type, pe.party_type, pe.party, pe.paid_amount,
               pe.received_amount, pe.paid_from, pe.paid_to,
               pe.reference_no, c.default_currency AS currency
        FROM `tabPayment Entry` pe
        INNER JOIN `tabCompany` c ON c.name = pe.company
        WHERE pe.company IN %(companies)s AND pe.docstatus = 1
            AND pe.posting_date > %(current_date)s
        ORDER BY pe.posting_date, pe.name
        """,
        {"companies": tuple(selected_companies), "current_date": current_date},
        as_dict=True,
    )

    return {
        "company": "__all" if company == "__all" else selected_companies[0],
        "as_of": str(as_of),
        "upcoming_from": str(current_date),
        "accounts": accounts,
        "upcoming": upcoming,
    }


@frappe.whitelist()
def get_cash_planning_data(as_of=None, company=None):
    from hrmscustomization.hrmscustomization.api.mis_dashboard import _check_access, classify_pl

    _check_access()
    companies = _allowed_companies()
    if company == "__all":
        selected_companies = companies
    else:
        company = company or _default_company()
        if company not in companies:
            frappe.throw("You do not have access to this company.", frappe.PermissionError)
        selected_companies = [company]

    as_of = getdate(as_of or today())
    accounts = frappe.get_all(
        "Account",
        filters={"company": ["in", selected_companies], "root_type": ["in", ["Income", "Expense"]], "is_group": 0},
        fields=["name", "company", "account_name", "account_number", "parent_account", "account_type", "root_type"],
    )
    account_map = {account.name: account for account in accounts}
    monthly_rows = frappe.db.sql(
        """
        SELECT gle.company, gle.account, MONTH(gle.posting_date) AS month,
               SUM(gle.debit - gle.credit) AS amount
        FROM `tabGL Entry` gle
        INNER JOIN `tabAccount` acc ON acc.name = gle.account
        WHERE gle.company IN %(companies)s AND gle.is_cancelled = 0
            AND acc.root_type IN ('Income', 'Expense')
            AND gle.posting_date BETWEEN %(year_start)s AND %(as_of)s
        GROUP BY gle.company, gle.account, MONTH(gle.posting_date)
        """,
        {
            "companies": tuple(selected_companies),
            "year_start": getdate(f"{as_of.year}-01-01"),
            "as_of": as_of,
        },
        as_dict=True,
    )

    account_values = {}
    totals = {key: [0.0] * 12 for key in ("income", "sales", "expense", "direct", "indirect")}
    for row in monthly_rows:
        account = account_map.get(row.account)
        if not account:
            continue
        section, _, sign = classify_pl(account)
        amount = flt(row.amount) * sign
        month = int(row.month) - 1
        if section in ("rev", "oi"):
            totals["income"][month] += amount
        elif section == "disc":
            totals["income"][month] -= amount
        if section == "rev":
            totals["sales"][month] += amount
        elif section == "disc":
            totals["sales"][month] -= amount
        if section in ("cogs", "opex", "da", "int"):
            totals["expense"][month] += amount
        if section == "cogs":
            totals["direct"][month] += amount
        elif section in ("opex", "da", "int"):
            totals["indirect"][month] += amount

        if section in ("cogs", "opex", "da", "int"):
            key = f"{row.company}::{row.account}"
            value = account_values.setdefault(
                key,
                {
                    "key": key,
                    "company": row.company,
                    "account": row.account,
                    "account_number": account.account_number or "",
                    "name": account.account_name or row.account,
                    "section": section,
                    "monthly": [0.0] * 12,
                },
            )
            value["monthly"][month] += amount

    for values in totals.values():
        for index, value in enumerate(values):
            values[index] = round(value, 2)
    for account in account_values.values():
        account["monthly"] = [round(value, 2) for value in account["monthly"]]

    return {
        "company": "__all" if company == "__all" else selected_companies[0],
        "as_of": str(as_of),
        "year": as_of.year,
        "month_count": as_of.month,
        "currency": frappe.get_cached_value("Company", selected_companies[0], "default_currency") if len(selected_companies) == 1 else "",
        **totals,
        "accounts": sorted(account_values.values(), key=lambda row: (row["company"], row["account_number"], row["name"])),
    }
