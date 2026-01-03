# Copyright (c) 2026, Aadhil and contributors
# For license information, please see license.txt

import frappe
from frappe.utils import flt


def execute(filters=None):
    return get_columns(), get_data(filters)


def get_columns():
    return [
        {
            "label": "Employee",
            "fieldname": "employee",
            "fieldtype": "Link",
            "options": "Employee",
            "width": 120
        },
        {
            "label": "Employee Name",
            "fieldname": "employee_name",
            "width": 180
        },
        {
            "label": "Total Working Hours",
            "fieldname": "working_hours",
            "fieldtype": "Float",
            "width": 150
        },
        {
            "label": "Normal OT Hours",
            "fieldname": "normal_ot_hours",
            "fieldtype": "Float",
            "width": 150
        },
        {
            "label": "Holiday OT Hours",
            "fieldname": "holiday_ot_hours",
            "fieldtype": "Float",
            "width": 160
        },
        {
            "label": "Special OT Hours",
            "fieldname": "special_ot_hours",
            "fieldtype": "Float",
            "width": 160
        },
        {
            "label": "Total OT Salary",
            "fieldname": "total_ot_salary",
            "fieldtype": "Currency",
            "width": 170
        }
    ]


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

    # -------------------------------------------------
    # 1️⃣ Attendance records having any OT
    # -------------------------------------------------
    attendance = frappe.db.sql(f"""
        SELECT
            a.employee,
            a.employee_name,
            a.working_hours,
            a.custom_normal_ot,
            a.custom_holiday_ot,
            a.custom_special_ot
        FROM `tabAttendance` a
        WHERE
            a.attendance_date BETWEEN %(from_date)s AND %(to_date)s
            {employee_condition}
            AND (
                IFNULL(a.custom_normal_ot,0) > 0 OR
                IFNULL(a.custom_holiday_ot,0) > 0 OR
                IFNULL(a.custom_special_ot,0) > 0
            )
    """, params, as_dict=1)

    # -------------------------------------------------
    # 2️⃣ Latest Base Salary per employee
    # -------------------------------------------------
    salary_map = get_salary_map()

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
            }

        base_salary = flt(salary_map.get(row.employee))
        hourly_salary = (base_salary / 30) / 8 if base_salary else 0

        normal_ot = flt(row.custom_normal_ot)
        holiday_ot = flt(row.custom_holiday_ot)
        special_ot = flt(row.custom_special_ot)
        working_hours = flt(row.working_hours)

        summary[row.employee]["working_hours"] = flt(
            summary[row.employee]["working_hours"] + working_hours, 2
        )
        summary[row.employee]["normal_ot_hours"] = flt(
            summary[row.employee]["normal_ot_hours"] + normal_ot, 2
        )
        summary[row.employee]["holiday_ot_hours"] = flt(
            summary[row.employee]["holiday_ot_hours"] + holiday_ot, 2
        )
        summary[row.employee]["special_ot_hours"] = flt(
            summary[row.employee]["special_ot_hours"] + special_ot, 2
        )

        summary[row.employee]["total_ot_salary"] = flt(
            summary[row.employee]["total_ot_salary"] +
            (hourly_salary * 1.25 * normal_ot +
             hourly_salary * 1.5  * holiday_ot +
             hourly_salary * 1.5  * special_ot),
            2
        )

    return list(summary.values())


def get_salary_map():
    rows = frappe.db.sql("""
        SELECT employee, base
        FROM `tabSalary Structure Assignment`
        WHERE docstatus = 1
        ORDER BY employee, from_date DESC
    """, as_dict=1)

    salary_map = {}
    for r in rows:
        if r.employee not in salary_map:
            salary_map[r.employee] = r.base

    return salary_map
