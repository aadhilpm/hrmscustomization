# Copyright (c) 2026
# For license information, please see license.txt

import frappe


def execute(filters=None):
    filters = dict(filters or {})

    # safety defaults
    filters.setdefault("year", frappe.utils.now_datetime().year)
    filters.setdefault("branch", None)

    columns = get_columns()
    data = get_data(filters)

    return columns, data


def get_columns():
    return [
        {
            "label": "Employee",
            "fieldname": "employee",
            "fieldtype": "Link",
            "options": "Employee",
            "width": 120,
        },
        {
            "label": "Employee Name",
            "fieldname": "employee_name",
            "width": 180,
        },
        {
            "label": "Total Salary",
            "fieldname": "total_salary",
            "fieldtype": "Currency",
            "width": 130,
        },
        {
            "label": "Joining Date",
            "fieldname": "joining_date",
            "fieldtype": "Date",
            "width": 120,
        },
        {
            "label": "Leave Type",
            "fieldname": "leave_type",
            "width": 150,
        },
        {
            "label": "Year",
            "fieldname": "year",
            "width": 80,
        },
        {
            "label": "Last Rejoining Date",
            "fieldname": "last_rejoining_date",
            "fieldtype": "Date",
            "width": 150,
        },
        {
            "label": "Allocated Days",
            "fieldname": "allocated_days",
            "width": 120,
        },
        {
            "label": "Leave Taken",
            "fieldname": "leave_taken",
            "width": 120,
        },
        {
            "label": "Year End Balance",
            "fieldname": "year_end_balance",
            "width": 140,
        },
        {
            "label": "Net Allocated Amount",
            "fieldname": "net_allocated_amount",
            "fieldtype": "Currency",
            "width": 160,
        },
    ]


def get_data(filters):
    return frappe.db.sql(
        """
        SELECT
            e.name AS employee,
            e.employee_name,
            IFNULL(ssa.custom_total_salary, 0) AS total_salary,
            e.date_of_joining AS joining_date,
            la.leave_type,
            YEAR(la.from_date) AS year,
            lt.last_rejoining_date,

            (la.total_leaves_allocated - IFNULL(la.unused_leaves, 0)) AS allocated_days,

            LEAST(
                IFNULL(lt.leave_taken, 0),
                (la.total_leaves_allocated - IFNULL(la.unused_leaves, 0))
            ) AS leave_taken,

            ROUND(
                (la.total_leaves_allocated - IFNULL(la.unused_leaves, 0))
                - LEAST(
                    IFNULL(lt.leave_taken, 0),
                    (la.total_leaves_allocated - IFNULL(la.unused_leaves, 0))
                ),
                2
            ) AS year_end_balance,

            ROUND(
                (
                    (la.total_leaves_allocated - IFNULL(la.unused_leaves, 0))
                    - LEAST(
                        IFNULL(lt.leave_taken, 0),
                        (la.total_leaves_allocated - IFNULL(la.unused_leaves, 0))
                    )
                ) * (IFNULL(ssa.custom_total_salary, 0) / 30),
                2
            ) AS net_allocated_amount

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
        """,
        filters,
        as_dict=True,
    )
