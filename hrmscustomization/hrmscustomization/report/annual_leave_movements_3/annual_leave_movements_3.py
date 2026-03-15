# Copyright (c) 2026
# For license information, please see license.txt

import frappe

def execute(filters=None):
    filters = dict(filters or {})

    filters.setdefault("employee", None)
    filters.setdefault("company", None)
    filters.setdefault("branch", None)
    filters.setdefault("year", None)

    columns = get_columns()
    data = get_data(filters)

    return columns, data


def get_columns():
    return [
        {"label": "Employee ID", "fieldname": "employee", "fieldtype": "Link", "options": "Employee", "width": 130},
        {"label": "Employee Name", "fieldname": "employee_name", "width": 180},
        {"label": "Joining Date", "fieldname": "joining_date", "fieldtype": "Date", "width": 120},
        {"label": "Salary", "fieldname": "salary", "fieldtype": "Currency", "width": 120},
        {"label": "Opening Leave Balance", "fieldname": "opening_leave_balance", "width": 170},
        {"label": "Opening Amount", "fieldname": "opening_amount", "fieldtype": "Currency", "width": 150},
        {"label": "New Allocated Leave", "fieldname": "new_allocated_leave", "width": 170},
        {"label": "Total Leave", "fieldname": "total_leave", "width": 120},
        {"label": "Leave Encashed", "fieldname": "leave_encashed", "width": 140},
        {"label": "Closing Leave Balance", "fieldname": "closing_leave_balance", "width": 170},
        {"label": "Closing Amount", "fieldname": "closing_amount", "fieldtype": "Currency", "width": 150},
    ]


def get_data(filters):
    year = filters.get("year")

    return frappe.db.sql(
        """
        SELECT
            e.name as employee,
            e.employee_name,
            e.date_of_joining as joining_date,
            IFNULL(ssa.salary,0) as salary,

            -- Opening leave balance (selected year allocation ki unused_leaves)
            IFNULL(prev_la.unused_leaves,0) as opening_leave_balance,
            ROUND((IFNULL(ssa.salary,0)/30) * IFNULL(prev_la.unused_leaves,0),2) as opening_amount,

            -- New leaves allocated in selected year
            ROUND(IFNULL(curr_la.new_leaves_allocated,0) + IFNULL(curr_adj.leaves_after_adjustment,0),2) as new_allocated_leave,

            -- Total leave = opening + new allocated
            ROUND(
                IFNULL(prev_la.unused_leaves,0) +
                IFNULL(curr_la.new_leaves_allocated,0) +
                IFNULL(curr_adj.leaves_after_adjustment,0),2
            ) as total_leave,

            -- Leave encashed in selected year
            IFNULL(le.encashment_days,0) as leave_encashed,

            -- Closing leave balance
            ROUND(
                (
                    IFNULL(prev_la.unused_leaves,0) +
                    IFNULL(curr_la.new_leaves_allocated,0) +
                    IFNULL(curr_adj.leaves_after_adjustment,0)
                ) - IFNULL(le.encashment_days,0),2
            ) as closing_leave_balance,

            -- Closing Amount
            ROUND(
                (
                    (
                        IFNULL(prev_la.unused_leaves,0) +
                        IFNULL(curr_la.new_leaves_allocated,0) +
                        IFNULL(curr_adj.leaves_after_adjustment,0)
                    ) - IFNULL(le.encashment_days,0)
                ) * (IFNULL(ssa.salary,0)/30),2
            ) as closing_amount

        FROM `tabEmployee` e

        -- Selected year Leave Allocation (unused_leaves as opening)
        LEFT JOIN (
            SELECT employee,
                   SUM(unused_leaves) as unused_leaves
            FROM `tabLeave Allocation`
            WHERE leave_type = 'Annual Leave'
              AND docstatus = 1
              AND YEAR(from_date) = %(year)s
              AND YEAR(to_date) = %(year)s
            GROUP BY employee
        ) prev_la ON prev_la.employee = e.name

        -- Current year Leave Allocation
        LEFT JOIN (
            SELECT employee,
                   SUM(new_leaves_allocated) as new_leaves_allocated
            FROM `tabLeave Allocation`
            WHERE leave_type = 'Annual Leave'
              AND docstatus = 1
              AND YEAR(from_date) = %(year)s
            GROUP BY employee
        ) curr_la ON curr_la.employee = e.name

        -- Current year Leave Adjustment
        LEFT JOIN (
            SELECT employee,
                   SUM(leaves_after_adjustment) as leaves_after_adjustment
            FROM `tabLeave Adjustment`
            WHERE docstatus = 1
              AND YEAR(from_date) = %(year)s
            GROUP BY employee
        ) curr_adj ON curr_adj.employee = e.name

        -- Current year Leave Encashment
        LEFT JOIN (
            SELECT employee,
                   SUM(encashment_days) as encashment_days
            FROM `tabLeave Encashment`
            WHERE docstatus = 1
              AND YEAR(encashment_date) = %(year)s
            GROUP BY employee
        ) le ON le.employee = e.name

        -- Salary Structure
        LEFT JOIN (
            SELECT employee,
                   MAX(custom_total_salary) as salary
            FROM `tabSalary Structure Assignment`
            WHERE docstatus = 1
            GROUP BY employee
        ) ssa ON ssa.employee = e.name

        WHERE e.status = 'Active'
          AND (%(employee)s IS NULL OR e.name = %(employee)s)
          AND (%(company)s IS NULL OR e.company = %(company)s)
          AND (%(branch)s IS NULL OR e.branch = %(branch)s)

        ORDER BY e.employee_name
        """,
        filters,
        as_dict=True,
    )