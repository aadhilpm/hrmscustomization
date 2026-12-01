"""Data provider for the construction executive dashboard."""

import frappe
from frappe import _
from frappe.utils import flt, get_first_day, get_last_day, getdate, today


@frappe.whitelist()
def get_dashboard_data(company=None, from_date=None, to_date=None):
	company = company or frappe.defaults.get_user_default("Company")
	if not company:
		company = frappe.db.get_value("Company", {}, "name")
	if not company:
		return {"company": "", "currency": "", "metrics": {}, "projects": [], "trend": [], "alerts": []}

	to_date = getdate(to_date or today())
	from_date = getdate(from_date or get_first_day(to_date))
	currency = frappe.db.get_value("Company", company, "default_currency") or ""

	# Use the GL as the source of truth for the company-level P&L.
	accounts = frappe.db.get_all("Account", filters={"company": company}, fields=["name", "account_type"])
	account_types = {row.name: row.account_type for row in accounts}
	pl = {"income": 0.0, "expense": 0.0, "cogs": 0.0}
	if account_types:
		rows = frappe.db.sql("""
			select account, sum(debit) debit, sum(credit) credit
			from `tabGL Entry`
			where company=%s and posting_date between %s and %s and is_cancelled=0
			group by account
		""", (company, from_date, to_date), as_dict=True)
		for row in rows:
			type_ = account_types.get(row.account) or ""
			if "income" in type_.lower():
				pl["income"] += flt(row.credit) - flt(row.debit)
			elif "cost of goods sold" in type_.lower():
				pl["cogs"] += flt(row.debit) - flt(row.credit)
			elif "expense" in type_.lower():
				pl["expense"] += flt(row.debit) - flt(row.credit)

	project_fields = ["name", "project_name", "status"]
	meta = frappe.get_meta("Project")
	for field in ("expected_start_date", "expected_end_date", "percent_complete", "estimated_costing", "total_costing_amount", "expected_revenue", "custom_contract_value", "contract_value", "notes"):
		if meta.has_field(field):
			project_fields.append(field)
	project_filters = {"company": company} if meta.has_field("company") else {}
	projects = frappe.db.get_all("Project", filters=project_filters, fields=project_fields, limit=500, order_by="modified desc")
	active = [p for p in projects if p.status not in ("Completed", "Cancelled")]
	project_rows = []
	late = 0
	for p in active:
		end = p.get("expected_end_date")
		is_late = bool(end and getdate(end) < to_date and flt(p.get("percent_complete")) < 100)
		late += int(is_late)
		contract_value = flt(p.get("contract_value") or p.get("custom_contract_value") or p.get("expected_revenue") or p.get("estimated_costing"))
		project_rows.append({
			"name": p.name, "project": p.get("project_name") or p.name,
			"status": p.status or "Open", "contract_value": contract_value,
			"actual_cost": flt(p.get("total_costing_amount")),
			"progress": flt(p.get("percent_complete")), "end_date": str(end or ""),
			"delayed": is_late,
		})

	# Current receivables/payables and bank balance from submitted ledger documents.
	receivable = _outstanding_total("Sales Invoice", company, "debit_to", "outstanding_amount")
	payable = _outstanding_total("Purchase Invoice", company, "credit_to", "outstanding_amount")
	bank = _bank_balance(company)

	monthly = []
	# Six monthly points ending at the selected period's final month.
	for offset in range(5, -1, -1):
		month = frappe.utils.add_months(to_date, -offset)
		start, end = get_first_day(month), get_last_day(month)
		monthly.append({"label": month.strftime("%b"), "revenue": round(_gl_total(company, start, end, "Income"), 2), "cost": round(_gl_total(company, start, end, "Expense") + _gl_total(company, start, end, "Cost of Goods Sold"), 2)})

	profit = pl["income"] - pl["cogs"] - pl["expense"]
	alerts = []
	if late:
		alerts.append({"level": "high", "label": _("Delayed projects"), "value": late})
	if profit < 0:
		alerts.append({"level": "critical", "label": _("Period is loss-making"), "value": _("Review costs and revenue")})
	if receivable:
		alerts.append({"level": "medium", "label": _("Customer receivables outstanding"), "value": _money(receivable, currency)})
	if payable:
		alerts.append({"level": "medium", "label": _("Supplier payables outstanding"), "value": _money(payable, currency)})

	return {
		"company": company, "currency": currency,
		"metrics": {
			"revenue": pl["income"], "gross_profit": pl["income"] - pl["cogs"],
			"net_profit": profit, "margin": (profit / pl["income"] * 100) if pl["income"] else 0,
			"expenses": pl["expense"] + pl["cogs"], "bank_balance": bank,
			"receivables": receivable, "payables": payable, "working_capital": bank + receivable - payable,
			"active_projects": len(active), "contract_value": sum(p["contract_value"] for p in project_rows),
			"backlog": sum(p["contract_value"] * max(0, 100-p["progress"])/100 for p in project_rows),
			"delayed_projects": late, "loss_projects": sum(1 for p in project_rows if p["contract_value"] and p["actual_cost"] > p["contract_value"]),
		}, "projects": project_rows, "trend": monthly, "alerts": alerts,
	}


def _outstanding_total(doctype, company, account_field, amount_field):
	if not frappe.db.table_exists(doctype):
		return 0
	meta = frappe.get_meta(doctype)
	if not all(meta.has_field(f) for f in (account_field, amount_field)):
		return 0
	return flt(frappe.db.sql(f"select sum({amount_field}) from `tab{doctype}` where company=%s and docstatus=1", company)[0][0])


def _bank_balance(company):
	return flt(frappe.db.sql("""
		select sum(debit - credit) from `tabGL Entry` gle
		inner join `tabAccount` a on a.name=gle.account
		where gle.company=%s and gle.is_cancelled=0 and a.account_type='Bank'
	""", company)[0][0])


def _gl_total(company, start, end, account_type):
	return flt(frappe.db.sql("""
		select sum(case when a.account_type like 'Income%%' then gle.credit-gle.debit else gle.debit-gle.credit end)
		from `tabGL Entry` gle inner join `tabAccount` a on a.name=gle.account
		where gle.company=%s and gle.posting_date between %s and %s and gle.is_cancelled=0 and a.account_type like %s
	""", (company, start, end, f"{account_type}%"))[0][0])


def _money(value, currency):
	return f"{currency} {flt(value):,.0f}".strip()
