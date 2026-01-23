import frappe
from frappe import _
from hrms.hr.report.employee_leave_balance.employee_leave_balance import get_data, Filters
from frappe.utils import nowdate

@frappe.whitelist()
def get_employee_annual_leave(employee):
    """
    Fetch Annual Leave for the given Employee
    starting from Employee Joining Date
    """

    if not employee:
        frappe.throw(_("Employee is required"))

    # 🔹 Get Employee Joining Date
    date_of_joining = frappe.db.get_value(
        "Employee",
        employee,
        "date_of_joining"
    )

    if not date_of_joining:
        frappe.throw(_("Employee Joining Date not found"))

    filters = Filters()
    filters.from_date = date_of_joining   # ✅ JOINING DATE
    filters.to_date = nowdate()
    filters.employee = employee

    report_data = get_data(filters)

    leave_balances = []

    for row in report_data:
        if row.leave_type == "Annual Leave" and row.employee == employee:
            leave_balances.append({
                "leave_type": row.leave_type or "",
                "opening_balance": float(row.opening_balance or 0),
                # "new_allocated": float(row.leaves_allocated or 0),
                "leaves_taken": float(row.leaves_taken or 0),
                "leave_expired": float(row.leaves_expired or 0),
                "closing_balance": float(row.closing_balance or 0)
            })

    return leave_balances
