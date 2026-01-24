import frappe
from frappe import _
from hrms.hr.report.employee_leave_balance.employee_leave_balance import get_data, Filters
from frappe.utils import nowdate


@frappe.whitelist()
def get_employee_annual_leave(employee):
    """
    Fetch Leave Balance for Leave Application
    Based on EMPLOYEE DATE OF JOINING

    - Opening, Allocated, Expired → from "Leave for Encashment (Days)"
    - Leaves Taken → Annual Leave (Un Paid) + Extended Leave (Unpaid)
    - Closing → opening + allocated - taken
    - Display Name → Always "Annual Leave (Un Paid)"
    """

    if not employee:
        frappe.throw(_("Employee is required"))

    # ✅ Employee Joining Date
    date_of_joining = frappe.db.get_value(
        "Employee",
        employee,
        "date_of_joining"
    )

    if not date_of_joining:
        frappe.throw(_("Employee Joining Date not found"))

    filters = Filters()
    filters.from_date = date_of_joining
    filters.to_date = nowdate()
    filters.employee = employee

    report_data = get_data(filters) or []

    encashment_row = None
    annual_unpaid_row = None
    extended_unpaid_row = None

    for row in report_data:
        if row.employee != employee:
            continue

        if row.leave_type == "Leave for Encashment (Days)":
            encashment_row = row

        elif row.leave_type == "Annual Leave (Un Paid)":
            annual_unpaid_row = row

        elif row.leave_type == "Extended  leave (Unpaid)":
            extended_unpaid_row = row

    leave_balances = []

    if encashment_row or annual_unpaid_row or extended_unpaid_row:
        opening = float(encashment_row.opening_balance or 0) if encashment_row else 0
        allocated = float(encashment_row.leaves_allocated or 0) if encashment_row else 0
        expired = float(encashment_row.leaves_expired or 0) if encashment_row else 0

        taken_annual = float(annual_unpaid_row.leaves_taken or 0) if annual_unpaid_row else 0
        taken_extended = float(extended_unpaid_row.leaves_taken or 0) if extended_unpaid_row else 0

        # ✅ SUM OF BOTH LEAVES
        taken = taken_annual + taken_extended

        closing = allocated - taken

        leave_balances.append({
            "leave_type": "Annual Leave (Un Paid)",
            "opening_balance": opening,
            "new_allocated": allocated,
            "leaves_taken": taken,
            "leave_expired": expired,
            "closing_balance": closing
        })

    return leave_balances
