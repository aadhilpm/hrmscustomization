import frappe
from datetime import datetime

def execute(filters=None):
    if not filters:
        filters = {}

    columns = [
        {"label": "Employee", "fieldname": "Employee", "fieldtype": "Data", "width": 130},
        {"label": "Employee Name", "fieldname": "Employee Name", "fieldtype": "Data", "width": 300},
        {"label": "Joining Date", "fieldname": "Joining Date", "fieldtype": "Date", "width": 120},
        {"label": "Basic Salary", "fieldname": "Basic Salary", "fieldtype": "Currency", "width": 120},
        {"label": "Accrued Days", "fieldname": "Accrued Days", "fieldtype": "Float", "width": 120},
        {"label": "Accrued Gratuity Amount", "fieldname": "Accrued Gratuity Amount", "fieldtype": "Currency", "width": 150},
        {"label": "Paid Gratuity", "fieldname": "Paid Gratuity", "fieldtype": "Currency", "width": 130},
        {"label": "Year End Gratuity Amount", "fieldname": "Year End Gratuity Amount", "fieldtype": "Currency", "width": 170},
    ]

    data = get_data(filters)

    return columns, data


def get_data(filters):
    from_date = filters.get("from_date") or "2000-01-01"
    to_date = filters.get("to_date") or datetime.today().strftime("%Y-%m-%d")
    branch = filters.get("branch")

    branch_filter = ""
    if branch:
        branch_filter = "AND e.branch = %(branch)s"

    query = f"""
        SELECT
            e.name AS Employee,
            e.employee_name AS `Employee Name`,
            e.date_of_joining AS `Joining Date`,
            ssa.base AS `Basic Salary`,

            -- CUMULATIVE ACCRUED DAYS LOGIC
            CASE
                WHEN TIMESTAMPDIFF(YEAR, e.date_of_joining, %(to_date)s) <= 5 THEN
                    TIMESTAMPDIFF(YEAR, e.date_of_joining, %(to_date)s) * 21
                ELSE
                    (5 * 21) +
                    ((TIMESTAMPDIFF(YEAR, e.date_of_joining, %(to_date)s) - 5) * 30)
            END AS `Accrued Days`,

            -- Accrued Gratuity Amount (still 21 rule yearly basis)
            ROUND(
                (DATEDIFF(%(to_date)s, GREATEST(e.date_of_joining, %(from_date)s)) + 1)
                * (21.0 / 365.0) * (ssa.base / 30.0),
                2
            ) AS `Accrued Gratuity Amount`,

            ROUND(IFNULL(gp.paid_amount, 0), 2) AS `Paid Gratuity`,

            ROUND(
                (
                    (DATEDIFF(%(to_date)s, GREATEST(e.date_of_joining, %(from_date)s)) + 1)
                    * (21.0 / 365.0) * (ssa.base / 30.0)
                )
                - IFNULL(gp.paid_amount, 0),
                2
            ) AS `Year End Gratuity Amount`

        FROM tabEmployee e

        LEFT JOIN (
            SELECT s1.employee, s1.base
            FROM `tabSalary Structure Assignment` s1
            WHERE s1.docstatus = 1
            AND s1.from_date = (
                SELECT MAX(from_date)
                FROM `tabSalary Structure Assignment`
                WHERE employee = s1.employee
                AND from_date <= %(to_date)s
                AND docstatus = 1
            )
        ) ssa ON ssa.employee = e.name

        LEFT JOIN (
            SELECT
                ss.employee,
                SUM(sd.amount) AS paid_amount
            FROM `tabSalary Slip` ss
            INNER JOIN `tabSalary Detail` sd ON sd.parent = ss.name
            WHERE ss.docstatus = 1
            AND sd.salary_component = 'Gratuity'
            AND ss.posting_date BETWEEN %(from_date)s AND %(to_date)s
            GROUP BY ss.employee
        ) gp ON gp.employee = e.name

        WHERE
            e.status = 'Active'
            AND ssa.base IS NOT NULL
            AND e.date_of_joining <= %(to_date)s
            {branch_filter}

        ORDER BY e.name
    """

    return frappe.db.sql(
        query,
        {
            "from_date": from_date,
            "to_date": to_date,
            "branch": branch
        },
        as_dict=1
    )
