import re
import frappe
from frappe import _
from frappe.utils import flt


def _classify_leave_type(leave_type):
    """Leave type ko spaces, brackets, hyphens aur case ignore karke sahi bucket mein daalta hai."""
    if not leave_type:
        return None
    
    # Sirf alphanumeric characters rakhain taaki special characters ka masla na ho
    norm = re.sub(r"[^a-z0-9]", "", leave_type.lower())

    # Leave Without Pay variations
    if "leavewithoutpay" in norm or norm == "lwp":
        return "leave_without_pay"
    
    # Extended Leave / Unpaid variations
    if "extended" in norm and ("unpaid" in norm or "lwp" in norm):
        return "extended_leave"
    
    # Annual Leave Unpaid variations (jo leaves_taken mein jaani hain)
    if "annualleave" in norm and ("unpaid" in norm or "withoutpay" in norm):
        return "leaves_taken"

    return None


@frappe.whitelist()
def get_employee_annual_leave(employee, current_doc=None):
    if not employee:
        frappe.throw(_("Employee is required"))

    # =======================================================
    # 1. NEW ALLOCATED (Leave for Encashment Days - Accrued)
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
    # =======================================================
    totals = {
        "leaves_taken": 0.0,
        "leave_without_pay": 0.0,
        "extended_leave": 0.0,
    }

    # Workflow_state check ko flexible banaya gaya hai taaki standard/custom states block na karein
    rows = frappe.db.sql("""
        SELECT leave_type, COALESCE(SUM(total_leave_days), 0) AS days
        FROM `tabLeave Application`
        WHERE docstatus = 1
          AND status = 'Approved'
          AND employee = %s
          AND from_date <= CURDATE()
          AND name != %s
        GROUP BY leave_type
    """, (employee, current_doc or ""), as_dict=True)

    for r in rows:
        bucket = _classify_leave_type(r.leave_type)
        if bucket:
            totals[bucket] += flt(r.days)

    leaves_updated = totals["leaves_taken"]
    leave_without_pay = totals["leave_without_pay"]
    extended_leave = totals["extended_leave"]

    # =======================================================
    # 3. LEAVE EXPIRED
    # =======================================================
    leave_expired = 0.0

    # =======================================================
    # 4. CLOSING BALANCE / NET ACCRUED LEAVE
    # =======================================================
    closing_balance = new_allocated - leaves_updated - leave_without_pay - extended_leave

    # =======================================================
    # FINAL RESPONSE FOR CHILD TABLE
    # =======================================================
    leave_balances = [{
        "leave_type": "Annual Leave (Un Paid)",
        "new_allocated": new_allocated,
        "leaves_taken": leaves_updated,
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
