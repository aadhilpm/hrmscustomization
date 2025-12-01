import frappe
from frappe import _
from hrms.hr.report.employee_leave_balance.employee_leave_balance import get_data, Filters
from frappe.utils import nowdate


@frappe.whitelist()
def get_employee_annual_leave(employee):
    """
    Fetch Leave Balance for Leave Application
    Based on CURRENT FISCAL YEAR
    """

    if not employee:
        frappe.throw(_("Employee is required"))

    # ✅ CURRENT FISCAL YEAR DATES
    fiscal_year = frappe.db.get_value(
        "Fiscal Year",
        {
            "year_start_date": ("<=", nowdate()),
            "year_end_date": (">=", nowdate())
        },
        ["year_start_date", "year_end_date"],
        as_dict=True
    )

    if not fiscal_year:
        frappe.throw(_("No Fiscal Year found for current date"))

    from_date = fiscal_year.year_start_date
    to_date = fiscal_year.year_end_date

    filters = Filters()
    filters.from_date = from_date
    filters.to_date = to_date
    filters.employee = employee

    report_data = get_data(filters) or []

    leave_balances = []

    allowed_leave_types = [
        "Annual Leave (Un Paid)",
        "Leave Without Pay",
        "Extended leave (Unpaid)"
    ]

    for row in report_data:
        if row.employee == employee and row.leave_type in allowed_leave_types:
            leave_balances.append({
                "leave_type": row.leave_type or "",
                "opening_balance": float(row.opening_balance or 0),
                "new_allocated": float(row.leaves_allocated or 0),
                "leaves_taken": float(row.leaves_taken or 0),
                "leave_expired": float(row.leaves_expired or 0),
                "closing_balance": float(row.closing_balance or 0)
            })

    return leave_balances
