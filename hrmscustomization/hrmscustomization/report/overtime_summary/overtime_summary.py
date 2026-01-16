# Copyright (c) 2026, Aadhil and contributors
# For license information, please see license.txt

import frappe
from frappe.utils import flt


def execute(filters=None):
    columns = get_columns()
    data = get_data(filters)

    return columns, data, {
        "branch": filters.get("branch") if filters else None
    }


# -----------------------------
# 1️⃣ Columns definition
# -----------------------------
def get_columns():
    return [
        {
            "label": "Employee",
            "fieldname": "employee",
            "fieldtype": "Link",
            "options": "Employee",
            "width": 300
        },
        {
            "label": "Employee Name",
            "fieldname": "employee_name",
            "width": 300
        },
        {
            "label": "Normal OT Hours",
            "fieldname": "normal_ot_hours",
            "fieldtype": "Float",
            "width": 200
        },
        {
            "label": "Holiday OT Days",
            "fieldname": "holiday_ot_hours",
            "fieldtype": "Int",
            "width": 180
        },
        {
            "label": "Total OT Salary",
            "fieldname": "total_ot_salary",
            "fieldtype": "Currency",
            "width": 190
        }
    ]


# -----------------------------
# 2️⃣ Data calculation
# -----------------------------
def get_data(filters):
    if not filters.get("from_date") or not filters.get("to_date"):
        frappe.throw("From Date and To Date are required")

    params = {
        "from_date": filters["from_date"],
        "to_date": filters["to_date"]
    }

    employee_condition = ""
    if filters.get("employee"):
        employee_condition = " AND a.employee = %(employee)s "
        params["employee"] = filters["employee"]

    branch_condition = ""
    if filters.get("branch"):
        branch_condition = " AND e.branch = %(branch)s "
        params["branch"] = filters["branch"]

    attendance = frappe.db.sql(f"""
        SELECT
            a.employee,
            a.employee_name,
            a.attendance_date,
            a.working_hours,
            a.custom_normal_ot,
            a.custom_holiday_ot
        FROM `tabAttendance` a
        INNER JOIN `tabEmployee` e ON e.name = a.employee
        WHERE
            a.attendance_date BETWEEN %(from_date)s AND %(to_date)s
            {employee_condition}
            {branch_condition}
            AND (
                IFNULL(a.custom_normal_ot,0) > 0 OR
                IFNULL(a.custom_holiday_ot,0) > 0
            )
    """, params, as_dict=1)

    # -----------------------------
    # 3️⃣ Aggregate per employee
    # -----------------------------
    summary = {}

    for row in attendance:
        if row.employee not in summary:
            summary[row.employee] = {
                "employee": row.employee,
                "employee_name": row.employee_name,
                "normal_ot_hours": 0.0,
                "holiday_ot_hours": 0.0,
                "total_ot_salary": 0.0,
            }

        # ✅ DATE-WISE SALARY (MAIN FIX)
        base_salary = get_salary_for_date(row.employee, row.attendance_date)
        hourly_salary = (base_salary / 30) / 8 if base_salary else 0

        normal_ot = flt(row.custom_normal_ot)
        holiday_ot = flt(row.custom_holiday_ot)

        # ✅ Holiday OT = 1 day per attendance if value exists
        holiday_ot_days = 1 if holiday_ot > 0 else 0

        summary[row.employee]["normal_ot_hours"] += normal_ot
        summary[row.employee]["holiday_ot_hours"] += holiday_ot_days

        # ✅ Salary Rule
        if holiday_ot > 0:
            summary[row.employee]["total_ot_salary"] += 100
        else:
            summary[row.employee]["total_ot_salary"] += hourly_salary * normal_ot

    # -----------------------------
    # 4️⃣ Convert to list
    # -----------------------------
    data = list(summary.values())

    # -----------------------------
    # 5️⃣ TOTAL row
    # -----------------------------
    total_normal_ot = 0
    total_holiday_ot = 0
    grand_total_salary = 0

    for row in data:
        total_normal_ot += flt(row["normal_ot_hours"])
        total_holiday_ot += flt(row["holiday_ot_hours"])
        grand_total_salary += flt(row["total_ot_salary"])

    data.append({
        "employee": "",
        "employee_name": "TOTAL",
        "normal_ot_hours": flt(total_normal_ot, 2),
        "holiday_ot_hours": flt(total_holiday_ot),
        "total_ot_salary": flt(grand_total_salary, 2),
        "is_total_row": 1
    })

    # -----------------------------
    # 6️⃣ Rounding
    # -----------------------------
    for row in data:
        row["normal_ot_hours"] = flt(row["normal_ot_hours"], 2)
        row["holiday_ot_hours"] = flt(row["holiday_ot_hours"], 2)
        row["total_ot_salary"] = flt(row["total_ot_salary"], 2)

    return data


# ------------------------------------------------
# 7️⃣ DATE-WISE SALARY FROM SALARY STRUCTURE ASSIGNMENT
# ------------------------------------------------
def get_salary_for_date(employee, attendance_date):
    row = frappe.db.sql("""
        SELECT custom_total_salary
        FROM `tabSalary Structure Assignment`
        WHERE
            employee = %s
            AND docstatus = 1
            AND from_date <= %s
        ORDER BY from_date DESC
        LIMIT 1
    """, (employee, attendance_date), as_dict=1)

    return flt(row[0].custom_total_salary) if row else 0
