import re

import frappe
from frappe import _
from frappe.utils import flt


def _classify_leave_type(leave_type):
    """Leave type ko spaces/case ignore karke sahi bucket mein daalta hai."""
    norm = re.sub(r"\s+", "", (leave_type or "").lower())

    if norm == "leavewithoutpay":
        return "leave_without_pay"
    if norm.startswith("extended") and "unpaid" in norm:
        return "extended_leave"
    if norm.startswith("annualleave") and "unpaid" in norm:
        return "leaves_taken"
    return None


@frappe.whitelist()
def get_employee_annual_leave(employee, current_doc=None):
    if not employee:
        frappe.throw(_("Employee is required"))

    # =======================================================
    # 1. NEW ALLOCATED (Leave for Encashment Days - Accrued)
    # Sum Leave Ledger entries but exclude 'Leave Encashment'
    # =======================================================
    encashment_accrued = frappe.db.sql("""
        SELECT COALESCE(SUM(leaves), 0)
        FROM `tabLeave Ledger Entry`
        WHERE docstatus = 1
          AND leave_type = 'Leave for Encashment (Days)'
          AND transaction_type != 'Leave Encashment'
          AND from_date <= CURDATE()
          AND employee = %s
    """, (employee,))[0][0] or 0.0

    new_allocated = float(encashment_accrued)

    # =======================================================
    # 2. UNPAID LEAVES (Annual Unpaid, LWP, Extended)
    # Sirf wo leaves jin ka poora workflow complete ho chuka ho:
    # submitted + status Approved + workflow_state Approved.
    # Current document aur workflow mein pending leaves shamil nahi.
    # =======================================================
    totals = {
        "leaves_taken": 0.0,
        "leave_without_pay": 0.0,
        "extended_leave": 0.0,
    }

    rows = frappe.db.sql("""
        SELECT leave_type, COALESCE(SUM(total_leave_days), 0) AS days
        FROM `tabLeave Application`
        WHERE docstatus = 1
          AND status = 'Approved'
          AND COALESCE(NULLIF(workflow_state, ''), 'Approved') = 'Approved'
          AND employee = %s
          AND from_date <= CURDATE()
          AND name != %s
        GROUP BY leave_type
    """, (employee, current_doc or ""), as_dict=True)

    for r in rows:
        bucket = _classify_leave_type(r.leave_type)
        if bucket:
            totals[bucket] += flt(r.days)

    leaves_taken = totals["leaves_taken"]
    leave_without_pay = totals["leave_without_pay"]
    extended_leave = totals["extended_leave"]

    # =======================================================
    # 3. LEAVE EXPIRED (Optional/Default 0 if not tracked)
    # =======================================================
    leave_expired = 0.0

    # =======================================================
    # 4. CLOSING BALANCE / NET ACCRUED LEAVE
    # Net Accrued = Encashment Accrued - All Unpaid Leaves
    # =======================================================
    closing_balance = new_allocated - leaves_taken - leave_without_pay - extended_leave

    # =======================================================
    # FINAL RESPONSE FOR CHILD TABLE
    # =======================================================
    leave_balances = [{
        "leave_type": "Annual Leave (Un Paid)",
        "new_allocated": new_allocated,
        "leaves_taken": leaves_taken,
        "leave_expired": leave_expired,
        "closing_balance": closing_balance,
        "leave_without_pay": leave_without_pay,
        "extended_leave": extended_leave
    }]

    return leave_balances


def validate_airfare(doc, method=None):
    # Airfare can be either Company or Personal, not both
    if doc.get("custom_airfare_company") and doc.get("custom_airfare_personal"):
        frappe.throw(_("Please select only one Airfare option: Company or Personal"))
