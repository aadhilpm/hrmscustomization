# Copyright (c) 2026, Aadhil and contributors
# For license information, please see license.txt

import frappe
from frappe.utils import flt

def execute(filters=None):
    if not filters:
        filters = {}

    # Ensure 'branch' key exists to avoid KeyError
    filters["branch"] = filters.get("branch")

    columns = [
        {"label": "Employee ID", "fieldname": "employee", "fieldtype": "Link", "options": "Employee", "width": 120},
        {"label": "Employee Name", "fieldname": "employee_name", "fieldtype": "Data", "width": 180},
        {"label": "Total Salary", "fieldname": "total_salary", "fieldtype": "Currency", "width": 120},
        {"label": "Joining Date", "fieldname": "joining_date", "fieldtype": "Date", "width": 120},
        {"label": "Leave Type", "fieldname": "leave_type", "fieldtype": "Data", "width": 120},
        {"label": "Last Rejoining Date", "fieldname": "last_rejoining_date", "fieldtype": "Date", "width": 120},
        {"label": "Allocated Days", "fieldname": "allocated_days", "fieldtype": "Float", "width": 120},
        {"label": "Leave Taken", "fieldname": "leave_taken", "fieldtype": "Float", "width": 120},
        {"label": "Year End Leave Balance", "fieldname": "year_end_leave_balance", "fieldtype": "Float", "width": 150},
        {"label": "Year End Leave Salary", "fieldname": "year_end_leave_salary", "fieldtype": "Currency", "width": 150},
    ]

    data = frappe.db.sql("""
        SELECT
            e.name AS employee,
            e.employee_name AS employee_name,
            IFNULL(ssa.custom_total_salary, 0) AS total_salary,
            DATE_FORMAT(e.date_of_joining, '%%d/%%m/%%Y') AS joining_date,
            la.leave_type AS leave_type,
            DATE_FORMAT(lt.last_rejoining_date, '%%d/%%m/%%Y') AS last_rejoining_date,
            (la.total_leaves_allocated - IFNULL(la.unused_leaves, 0)) AS allocated_days,
            IFNULL(lt.leave_taken, 0) AS leave_taken,
            ((la.total_leaves_allocated - IFNULL(la.unused_leaves, 0)) - IFNULL(lt.leave_taken, 0)) AS year_end_leave_balance,
            ROUND(
                (IFNULL(ssa.custom_total_salary, 0) / 30)
                *
                ((la.total_leaves_allocated - IFNULL(la.unused_leaves, 0)) - IFNULL(lt.leave_taken, 0)),
                2
            ) AS year_end_leave_salary
        FROM `tabLeave Allocation` la
        INNER JOIN `tabEmployee` e
            ON e.name = la.employee
        LEFT JOIN (
            SELECT
                employee,
                YEAR(from_date) AS year,
                SUM(total_leave_days) AS leave_taken,
                MAX(DATE_ADD(to_date, INTERVAL 1 DAY)) AS last_rejoining_date
            FROM `tabLeave Application`
            WHERE
                docstatus = 1
                AND status = 'Approved'
                AND leave_type = 'Annual Leave Days'
            GROUP BY employee, YEAR(from_date)
        ) lt
            ON lt.employee = la.employee
            AND lt.year = YEAR(la.from_date)
        LEFT JOIN `tabSalary Structure Assignment` ssa
            ON ssa.employee = e.name
            AND ssa.docstatus = 1
            AND ssa.from_date = (
                SELECT MAX(ssa2.from_date)
                FROM `tabSalary Structure Assignment` ssa2
                WHERE ssa2.employee = e.name
                AND ssa2.docstatus = 1
                AND ssa2.from_date <= la.to_date
            )
        WHERE
            la.docstatus = 1
            AND la.leave_type = 'Annual Leave'
            AND YEAR(la.from_date) = %(year)s
            AND e.status = 'Active'
            AND (%(branch)s IS NULL OR e.branch = %(branch)s)
        ORDER BY e.employee_name
    """, filters, as_dict=1)

    return columns, data
