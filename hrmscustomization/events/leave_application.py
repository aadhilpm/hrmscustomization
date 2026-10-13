import frappe
from frappe import _
from frappe.utils import nowdate

@frappe.whitelist()
def get_employee_annual_leave(employee):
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
    # From tabLeave Application
    # Leave type matching spaces aur case se azaad hai
    # (REPLACE spaces + LOWER), sirf Approved applications
    # =======================================================
    unpaid_data = frappe.db.sql("""
        SELECT
            COALESCE(SUM(CASE
                WHEN LOWER(REPLACE(leave_type, ' ', '')) = 'annualleave(unpaid)'
                THEN total_leave_days ELSE 0 END), 0) AS annual_unpaid,
            COALESCE(SUM(CASE
                WHEN LOWER(REPLACE(leave_type, ' ', '')) = 'leavewithoutpay'
                THEN total_leave_days ELSE 0 END), 0) AS leave_without_pay,
            COALESCE(SUM(CASE
                WHEN LOWER(REPLACE(leave_type, ' ', '')) LIKE 'extended%%leave(unpaid)%%'
                THEN total_leave_days ELSE 0 END), 0) AS extended_unpaid
        FROM `tabLeave Application`
        WHERE docstatus = 1
          AND status = 'Approved'
          AND employee = %s
          AND from_date <= CURDATE()
    """, (employee,), as_dict=True)[0]

    leaves_taken = float(unpaid_data.get("annual_unpaid", 0))
    leave_without_pay = float(unpaid_data.get("leave_without_pay", 0))
    extended_leave = float(unpaid_data.get("extended_unpaid", 0))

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
