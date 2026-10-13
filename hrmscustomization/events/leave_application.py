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
    # `docstatus = 1` matlab jo leaves approve/submit ho chuki hain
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
        lt = (r.leave_type or "").lower()
        days = flt(r.total_leave_days)

        # Keywords ke zariye automatically categorize karna
        if "without pay" in lt or "lwp" in lt:
            leave_without_pay += days
        elif "extended" in lt:
            extended_leave += days
        elif "annual" in lt and ("unpaid" in lt or "un-paid" in lt or "without" in lt):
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
