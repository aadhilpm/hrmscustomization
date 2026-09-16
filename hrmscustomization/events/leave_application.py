import frappe
from frappe import _
from hrms.hr.report.employee_leave_balance.employee_leave_balance import get_data, Filters
from frappe.utils import nowdate


@frappe.whitelist()
def get_employee_annual_leave(employee):
    """
    Fetch Leave Balance for Leave Application
    Based on EMPLOYEE DATE OF JOINING

    Existing fields:
    - Opening, Allocated, Expired → from "Leave for Encashment (Days)"
    - Leaves Taken → Annual Leave (Un Paid) + Extended Leave (Unpaid)
    - Closing → allocated - taken
    - Display Name → Always "Annual Leave (Un Paid)"

    Additional fields:
    - Leave Without Pay
    - Extended Leave
    """

    if not employee:
        frappe.throw(_("Employee is required"))

    # =======================================================
    # Employee Joining Date
    # =======================================================
    date_of_joining = frappe.db.get_value(
        "Employee",
        employee,
        "date_of_joining"
    )

    if not date_of_joining:
        frappe.throw(_("Employee Joining Date not found"))

    # =======================================================
    # Leave Balance Report Filters
    # =======================================================
    filters = Filters()
    filters.from_date = date_of_joining
    filters.to_date = nowdate()
    filters.employee = employee

    report_data = get_data(filters) or []

    # =======================================================
    # Leave Rows
    # =======================================================
    encashment_row = None
    annual_unpaid_row = None
    extended_unpaid_row = None
    leave_without_pay_row = None

    for row in report_data:

        if row.employee != employee:
            continue

        if row.leave_type == "Leave for Encashment (Days)":
            encashment_row = row

        elif row.leave_type == "Annual Leave (Un Paid)":
            annual_unpaid_row = row

        elif row.leave_type == "Extended  leave (Unpaid)":
            extended_unpaid_row = row

        elif row.leave_type == "Leave Without Pay":
            leave_without_pay_row = row

    # =======================================================
    # Final Leave Balance
    # =======================================================
    leave_balances = []

    if encashment_row or annual_unpaid_row or extended_unpaid_row:

        # ---------------------------------------------------
        # Existing values
        # ---------------------------------------------------
        opening = (
            float(encashment_row.opening_balance or 0)
            if encashment_row
            else 0
        )

        allocated = (
            float(encashment_row.leaves_allocated or 0)
            if encashment_row
            else 0
        )

        expired = (
            float(encashment_row.leaves_expired or 0)
            if encashment_row
            else 0
        )

        taken_annual = (
            float(annual_unpaid_row.leaves_taken or 0)
            if annual_unpaid_row
            else 0
        )

        taken_extended = (
            float(extended_unpaid_row.leaves_taken or 0)
            if extended_unpaid_row
            else 0
        )

        # ---------------------------------------------------
        # Existing calculation - DO NOT CHANGE
        # ---------------------------------------------------
        taken = taken_annual + taken_extended

        closing = allocated - taken

        # ---------------------------------------------------
        # New fields
        # ---------------------------------------------------

        # Leave Without Pay
        leave_without_pay = (
            float(leave_without_pay_row.leaves_taken or 0)
            if leave_without_pay_row
            else 0
        )

        # Extended Leave
        extended_leave = (
            float(extended_unpaid_row.leaves_taken or 0)
            if extended_unpaid_row
            else 0
        )

        # ===================================================
        # Single Row
        # ===================================================
        leave_balances.append({
            # Existing fields
            "leave_type": "Annual Leave (Un Paid)",
            "opening_balance": opening,
            "new_allocated": allocated,
            "leaves_taken": taken,
            "leave_expired": expired,
            "closing_balance": closing,

            # New fields
            "leave_without_pay": leave_without_pay,
            "extended_leave": extended_leave
        })

    return leave_balances