import re
import frappe
from frappe import _
from frappe.utils import flt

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
    # 2. AUTOMATIC SCANNING OF ALL PREVIOUS SUBMITTED LEAVES
    # =======================================================
    rows = frappe.db.sql("""
        SELECT leave_type, total_leave_days
        FROM `tabLeave Application`
        WHERE docstatus = 1
          AND employee = %s
          AND name != %s
    """, (employee, current_doc or ""), as_dict=True)

    leaves_taken = 0.0
    leave_without_pay = 0.0
    extended_leave = 0.0

    for r in rows:
        # Sari spaces, brackets aur special characters remove kar ke lowercase bana dein
        lt_clean = re.sub(r"[^a-z0-9]", "", (r.leave_type or "").lower())
        days = flt(r.total_leave_days)

        # 1. Leave Without Pay check
        if "leavewithoutpay" in lt_clean or lt_clean == "lwp":
            leave_without_pay += days
        
        # 2. Extended Leave check
        elif "extended" in lt_clean:
            extended_leave += days
        
        # 3. Annual Leave Un Paid check (Ab spaces khatam hone ki wajah se ye "annualleaveunpaid" ban kar perfectly match ho ga)
        elif "annual" in lt_clean and ("unpaid" in lt_clean or "un" in lt_clean or "paid" in lt_clean):
            leaves_taken += days

    # =======================================================
    # 3. LEAVE EXPIRED
    # =======================================================
    leave_expired = 0.0

    # =======================================================
    # 4. CLOSING BALANCE / NET ACCRUED LEAVE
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
