import frappe
from frappe import _
from hrms.hr.report.employee_leave_balance.employee_leave_balance import get_data, Filters
from frappe.utils import nowdate


@frappe.whitelist()
def get_employee_annual_leave(employee):
    """
    Fetch Leave Balance for Leave Application
    Based on CURRENT FISCAL YEAR

    - Opening, Allocated, Expired → from "Annual Leave (Encashment)"
    - Leaves Taken → from "Extended Annual leave (Unpaid)"
    - Closing → opening + allocated - taken ✅
    - Display Name → Always "Extended Annual leave (Unpaid)"
    """

    if not employee:
        frappe.throw(_("Employee is required"))

    # ✅ Current Fiscal Year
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

    filters = Filters()
    filters.from_date = fiscal_year.year_start_date
    filters.to_date = fiscal_year.year_end_date
    filters.employee = employee

    report_data = get_data(filters) or []

    encashment_row = None
    unpaid_row = None

    for row in report_data:
        if row.employee != employee:
            continue

        if row.leave_type == "Annual Leave (Encashment)":
            encashment_row = row

        if row.leave_type == "Extended Annual leave (Unpaid)":
            unpaid_row = row

    leave_balances = []

    if encashment_row or unpaid_row:
        opening = float(encashment_row.opening_balance or 0) if encashment_row else 0
        allocated = float(encashment_row.leaves_allocated or 0) if encashment_row else 0
        expired = float(encashment_row.leaves_expired or 0) if encashment_row else 0
        taken = float(unpaid_row.leaves_taken or 0) if unpaid_row else 0

        # ✅ ✅ ✅ FORMULA APPLIED HERE
        closing = opening + allocated - taken

        leave_balances.append({
            "leave_type": "Extended Annual leave (Unpaid)",
            "opening_balance": opening,
            "new_allocated": allocated,
            "leaves_taken": taken,
            "leave_expired": expired,
            "closing_balance": closing
        })

    return leave_balances
