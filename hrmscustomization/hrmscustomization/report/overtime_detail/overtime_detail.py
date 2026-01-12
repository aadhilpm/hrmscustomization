import frappe
from frappe.utils import flt


def execute(filters=None):
    columns = get_columns()
    data = get_data(filters)

    return columns, data, {
        "branch": filters.get("branch") if filters else None
    }


def get_columns():
    return [
        {"label": "Employee", "fieldname": "employee", "fieldtype": "Link", "options": "Employee", "width": 120},
        {"label": "Employee Name", "fieldname": "employee_name", "width": 160},
        {"label": "Date", "fieldname": "date", "fieldtype": "Date", "width": 100},
        {"label": "Working Hours", "fieldname": "working_hours", "width": 120},
        {"label": "Normal OT Hours", "fieldname": "normal_ot_hours", "width": 140},
        {"label": "Holiday OT Hours", "fieldname": "holiday_ot_hours", "width": 150},
        {"label": "Special OT Hours", "fieldname": "special_ot_hours", "width": 150},
        {"label": "Total OT Salary", "fieldname": "total_ot_salary", "fieldtype": "Currency", "width": 150},
    ]


def get_data(filters):
    if not filters.get("from_date") or not filters.get("to_date"):
        frappe.throw("From Date and To Date are required")

    params = {
        "from_date": filters["from_date"],
        "to_date": filters["to_date"],
    }

    employee_condition = ""
    if filters.get("employee"):
        employee_condition = " AND a.employee = %(employee)s "
        params["employee"] = filters["employee"]

    branch_condition = ""
    if filters.get("branch"):
        branch_condition = " AND e.branch = %(branch)s "
        params["branch"] = filters["branch"]

    attendance = frappe.db.sql("""
        SELECT
            a.employee,
            a.employee_name,
            a.attendance_date,
            a.working_hours,
            a.custom_normal_ot,
            a.custom_holiday_ot,
            a.custom_special_ot
        FROM `tabAttendance` a
        JOIN `tabEmployee` e ON e.name = a.employee
        WHERE
            a.attendance_date BETWEEN %(from_date)s AND %(to_date)s
            {employee_condition}
            {branch_condition}
            AND (
                IFNULL(a.custom_normal_ot,0) > 0 OR
                IFNULL(a.custom_holiday_ot,0) > 0 OR
                IFNULL(a.custom_special_ot,0) > 0
            )
        ORDER BY a.employee, a.attendance_date
    """.format(
        employee_condition=employee_condition,
        branch_condition=branch_condition
    ), params, as_dict=1)

    salary_map = get_salary_map()
    data = []

    total_working_hours = 0
    total_normal_ot = 0
    total_holiday_ot = 0
    total_special_ot = 0
    grand_total_salary = 0

    for r in attendance:
        base_salary = flt(salary_map.get(r.employee))
        hourly_rate = base_salary / 30 / 8

        # ✅ FIXED SALARY RULE
        if flt(r.custom_holiday_ot) > 0 or flt(r.custom_special_ot) > 0:
            total_salary = 100
        else:
            total_salary = flt(r.custom_normal_ot) * hourly_rate

        total_working_hours += flt(r.working_hours)
        total_normal_ot += flt(r.custom_normal_ot)
        total_holiday_ot += flt(r.custom_holiday_ot)
        total_special_ot += flt(r.custom_special_ot)
        grand_total_salary += flt(total_salary)

        data.append({
            "employee": r.employee,
            "employee_name": r.employee_name,
            "date": r.attendance_date,
            "working_hours": flt(r.working_hours),
            "normal_ot_hours": flt(r.custom_normal_ot),
            "holiday_ot_hours": flt(r.custom_holiday_ot),
            "special_ot_hours": flt(r.custom_special_ot),
            "total_ot_salary": flt(total_salary, 2),
        })

    # ✅ TOTAL ROW
    data.append({
        "employee": "",
        "employee_name": "<b>TOTAL</b>",
        "date": "",
        "working_hours": flt(total_working_hours),
        "normal_ot_hours": flt(total_normal_ot),
        "holiday_ot_hours": flt(total_holiday_ot),
        "special_ot_hours": flt(total_special_ot),
        "total_ot_salary": flt(grand_total_salary, 2),
        "is_total_row": 1
    })

    return data


def get_salary_map():
    rows = frappe.db.sql("""
        SELECT employee, custom_total_salary
        FROM `tabSalary Structure Assignment`
        WHERE docstatus = 1
        ORDER BY employee, from_date DESC
    """, as_dict=1)

    salary_map = {}
    for r in rows:
        if r.employee not in salary_map:
            salary_map[r.employee] = r.custom_total_salary

    return salary_map
