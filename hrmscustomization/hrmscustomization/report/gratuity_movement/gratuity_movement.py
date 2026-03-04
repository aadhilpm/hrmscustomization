import frappe

def execute(filters=None):
    if not filters:
        filters = {}

    data = get_data(filters)

    # Define columns (same order as SQL query)
    columns = [
        {"label": "Employee", "fieldname": "Employee", "fieldtype": "Data", "width": 130},
        {"label": "Employee Name", "fieldname": "Employee Name", "fieldtype": "Data", "width": 300},
        {"label": "Joining Date", "fieldname": "Joining Date", "fieldtype": "Date", "width": 120},
        {"label": "Basic Salary", "fieldname": "Basic Salary", "fieldtype": "Currency", "width": 120},
        {"label": "Accrued Days", "fieldname": "Accrued Days", "fieldtype": "Float", "width": 120},
        {"label": "Accrued Gratuity Amount", "fieldname": "Accrued Gratuity Amount", "fieldtype": "Currency", "width": 130},
        {"label": "Paid Gratuity", "fieldname": "Paid Gratuity", "fieldtype": "Currency", "width": 120},
        {"label": "Year End Gratuity Amount", "fieldname": "Year End Gratuity Amount", "fieldtype": "Currency", "width": 130},
    ]

    # Return 6 values as Frappe expects
    return columns, data, None, None, None, 0  # message, chart, report_summary, skip_total_row

def get_data(filters):
    year = filters.get("year")
    branch = filters.get("branch") or None

    query = """
       SELECT
            e.name AS Employee,
            e.employee_name AS `Employee Name`,
            e.date_of_joining AS `Joining Date`,
            ssa.base AS `Basic Salary`,

            ROUND(

            CASE

                WHEN YEAR(e.date_of_joining) = %(year)s
                THEN
                    (
                        (DATEDIFF(CONCAT(%(year)s, '-12-31'), e.date_of_joining) + 1)
                        * (21.0 / 365.0)
                    )

                -- ✅ 2) If employee completes 5 years inside filter year (split case)
                WHEN YEAR(DATE_ADD(e.date_of_joining, INTERVAL 5 YEAR)) = %(year)s
                THEN
                    (
                        -- Before completing 5 years → 21 rule
                        (
                            DATEDIFF(
                                DATE_ADD(e.date_of_joining, INTERVAL 5 YEAR),
                                CONCAT(%(year)s, '-01-01')
                            )
                            * (21.0 / 365.0)
                        )

                        +

                        -- After completing 5 years → 30 rule
                        (
                            DATEDIFF(
                                CONCAT(%(year)s, '-12-31'),
                                DATE_ADD(e.date_of_joining, INTERVAL 5 YEAR)
                            )
                            * (30.0 / 365.0)
                        )
                    )

                -- ✅ 3) Less than 5 years till year end
                WHEN TIMESTAMPDIFF(YEAR, e.date_of_joining, CONCAT(%(year)s, '-12-31')) < 5
                THEN
                    21

                -- ✅ 4) More than 5 years
                ELSE
                    30

            END

            , 2) AS `Accrued Days`,

            ROUND(
                (ssa.base / 30.0) *
                (
                    CASE

                        WHEN YEAR(e.date_of_joining) = %(year)s
                        THEN
                            (
                                (DATEDIFF(CONCAT(%(year)s, '-12-31'), e.date_of_joining) + 1)
                                * (21.0 / 365.0)
                            )

                        WHEN YEAR(DATE_ADD(e.date_of_joining, INTERVAL 5 YEAR)) = %(year)s
                        THEN
                            (
                                (
                                    DATEDIFF(
                                        DATE_ADD(e.date_of_joining, INTERVAL 5 YEAR),
                                        CONCAT(%(year)s, '-01-01')
                                    )
                                    * (21.0 / 365.0)
                                )
                                +
                                (
                                    DATEDIFF(
                                        CONCAT(%(year)s, '-12-31'),
                                        DATE_ADD(e.date_of_joining, INTERVAL 5 YEAR)
                                    )
                                    * (30.0 / 365.0)
                                )
                            )

                        WHEN TIMESTAMPDIFF(YEAR, e.date_of_joining, CONCAT(%(year)s, '-12-31')) < 5
                        THEN 21

                        ELSE 30

                    END
                ),
                2
            ) AS `Accrued Gratuity Amount`,

            ROUND(IFNULL(gp.paid_amount, 0), 2) AS `Paid Gratuity`,

            ROUND(
                (ssa.base / 30.0) *
                (
                    CASE

                        WHEN YEAR(e.date_of_joining) = %(year)s
                        THEN
                            (
                                (DATEDIFF(CONCAT(%(year)s, '-12-31'), e.date_of_joining) + 1)
                                * (21.0 / 365.0)
                            )

                        WHEN YEAR(DATE_ADD(e.date_of_joining, INTERVAL 5 YEAR)) = %(year)s
                        THEN
                            (
                                (
                                    DATEDIFF(
                                        DATE_ADD(e.date_of_joining, INTERVAL 5 YEAR),
                                        CONCAT(%(year)s, '-01-01')
                                    )
                                    * (21.0 / 365.0)
                                )
                                +
                                (
                                    DATEDIFF(
                                        CONCAT(%(year)s, '-12-31'),
                                        DATE_ADD(e.date_of_joining, INTERVAL 5 YEAR)
                                    )
                                    * (30.0 / 365.0)
                                )
                            )

                        WHEN TIMESTAMPDIFF(YEAR, e.date_of_joining, CONCAT(%(year)s, '-12-31')) < 5
                        THEN 21

                        ELSE 30

                    END
                ),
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
                    AND from_date <= CONCAT(%(year)s, '-12-31')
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
            AND ss.posting_date BETWEEN
                CONCAT(%(year)s, '-01-01')
                AND CONCAT(%(year)s, '-12-31')
            GROUP BY ss.employee
        ) gp ON gp.employee = e.name

        WHERE
            e.status = 'Active'
            AND ssa.base IS NOT NULL
            AND (
                %(branch)s IS NULL
                OR %(branch)s = ''
                OR e.branch = %(branch)s
            )

        ORDER BY e.name;

    """

    return frappe.db.sql(query, {"year": year, "branch": branch}, as_dict=1)
