import frappe
from frappe import _
from hrms.hr.report.employee_leave_balance.employee_leave_balance import get_data, Filters
from frappe.utils import get_first_day, nowdate

@frappe.whitelist()
def get_employee_annual_leave(employee):
    """
    Fetch Annual Leave for the given Employee using Employee Leave Balance report
    with correct opening & closing balance
    """
    if not employee:
        frappe.throw(_("Employee is required"))

    filters = Filters()
    # Set from_date = fiscal year start
    fiscal_year_start = frappe.db.get_value("Fiscal Year", {"year_start_date": ("<=", nowdate()), "year_end_date": (">=", nowdate())}, "year_start_date")
    filters.from_date = fiscal_year_start or get_first_day(nowdate())
    filters.to_date = nowdate()
    filters.employee = employee

    report_data = get_data(filters)

    leave_balances = []

    for row in report_data:
        if row.leave_type == "Leave Without Pay" and row.employee == employee:
            leave_balances.append({
                "leave_type": row.leave_type or "",
                "opening_balance": float(row.opening_balance or 0),
                "new_allocated": float(row.leaves_allocated or 0),
                "leaves_taken": float(row.leaves_taken or 0),
                "leave_expired": float(row.leaves_expired or 0),
                "closing_balance": float(row.closing_balance or 0)
            })

    return leave_balances
