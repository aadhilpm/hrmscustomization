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
            "width": 150
        },
        {
            "label": "Employee Name",
            "fieldname": "employee_name",
            "width": 200
        },
        {
            "label": "Normal OT Hours",
            "fieldname": "normal_ot_hours",
            "fieldtype": "Float",
            "width": 200
        },
        {
            "label": "Holiday OT Hours",
            "fieldname": "holiday_ot_hours",
            "fieldtype": "Float",
            "width": 180
        },
        {
            "label": "Special OT Hours",
            "fieldname": "special_ot_hours",
            "fieldtype": "Float",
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

    brach_condition = ""
    if filters.get("branch"):
        brach_condition = " AND e.branch = %(branch)s "
        params["branch"] = filters["branch"]

    attendance = frappe.db.sql(f"""
        SELECT
            a.employee,
            a.employee_name,
            a.working_hours,
            a.custom_normal_ot,
            a.custom_holiday_ot,
            a.custom_special_ot
        FROM `tabAttendance` a
        INNER JOIN `tabEmployee` e ON e.name = a.employee
        WHERE
            a.attendance_date BETWEEN %(from_date)s AND %(to_date)s
            {employee_condition}
            {brach_condition.replace("a.branch", "e.branch")}
            AND (
                IFNULL(a.custom_normal_ot,0) > 0 OR
                IFNULL(a.custom_holiday_ot,0) > 0 OR
                IFNULL(a.custom_special_ot,0) > 0
            )
    """, params, as_dict=1)

    # -----------------------------
    # 3️⃣ Salary map
    # -----------------------------
    salary_map = get_salary_map()

    # -----------------------------
    # 4️⃣ Aggregate per employee
    # -----------------------------
    summary = {}

    for row in attendance:
        if row.employee not in summary:
            summary[row.employee] = {
                "employee": row.employee,
                "employee_name": row.employee_name,
                "working_hours": 0.0,
                "normal_ot_hours": 0.0,
                "holiday_ot_hours": 0.0,
                "special_ot_hours": 0.0,
                "total_ot_salary": 0.0,
                "has_holiday_or_special": False
            }

        base_salary = flt(salary_map.get(row.employee))
        hourly_salary = (base_salary / 30) / 8 if base_salary else 0

        normal_ot = flt(row.custom_normal_ot)
        holiday_ot = flt(row.custom_holiday_ot)
        special_ot = flt(row.custom_special_ot)
        working_hours = flt(row.working_hours)

        summary[row.employee]["working_hours"] += working_hours
        summary[row.employee]["normal_ot_hours"] += normal_ot
        summary[row.employee]["holiday_ot_hours"] += holiday_ot
        summary[row.employee]["special_ot_hours"] += special_ot

        # ✅ FLAG ONLY (salary decide baad me hogi)
        if holiday_ot > 0 or special_ot > 0:
            summary[row.employee]["has_holiday_or_special"] = True
        else:
            summary[row.employee]["total_ot_salary"] += hourly_salary * normal_ot

    # -----------------------------
    # 5️⃣ FINAL salary rule apply
    # -----------------------------
    for emp in summary.values():
        if emp["has_holiday_or_special"]:
            emp["total_ot_salary"] = 100

        emp.pop("has_holiday_or_special", None)

    # -----------------------------
    # 6️⃣ Convert to list
    # -----------------------------
    data = list(summary.values())

    # -----------------------------
    # 7️⃣ TOTAL row
    # -----------------------------
    total_normal_ot = 0
    total_holiday_ot = 0
    total_special_ot = 0
    grand_total_salary = 0

    for row in data:
        total_normal_ot += flt(row["normal_ot_hours"])
        total_holiday_ot += flt(row["holiday_ot_hours"])
        total_special_ot += flt(row["special_ot_hours"])
        grand_total_salary += flt(row["total_ot_salary"])

    data.append({
        "employee": "",
        "employee_name": "TOTAL",
        "normal_ot_hours": flt(total_normal_ot, 2),
        "holiday_ot_hours": flt(total_holiday_ot, 2),
        "special_ot_hours": flt(total_special_ot, 2),
        "total_ot_salary": flt(grand_total_salary, 2),
        "is_total_row": 1
    })

    # -----------------------------
    # 8️⃣ Rounding
    # -----------------------------
    for row in data:
        row["normal_ot_hours"] = flt(row["normal_ot_hours"], 2)
        row["holiday_ot_hours"] = flt(row["holiday_ot_hours"], 2)
        row["special_ot_hours"] = flt(row["special_ot_hours"], 2)
        row["total_ot_salary"] = flt(row["total_ot_salary"], 2)

    return data


# -----------------------------
# 9️⃣ Salary mapping helper
# -----------------------------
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
