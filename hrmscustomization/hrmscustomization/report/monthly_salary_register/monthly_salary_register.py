import frappe
from frappe.utils import flt

salary_slip = frappe.qb.DocType("Salary Slip")


def execute(filters=None):
    if not filters:
        filters = {}

    columns = get_columns()
    data = []

    salary_slips = get_salary_slips(filters)
    if not salary_slips:
        return columns, data

    for ss in salary_slips:

        # ───────── BASIC FROM SALARY STRUCTURE ASSIGNMENT ─────────
        basic = frappe.db.get_value(
            "Salary Structure Assignment",
            {
                "employee": ss.employee,
                "docstatus": 1,
                "from_date": ["<=", ss.start_date]
            },
            "base",
            order_by="from_date desc"
        ) or 0.0

        basic = flt(basic)

        # ───────── ALLOWANCES FROM EARNINGS ─────────
        earnings = frappe.db.get_all(
            "Salary Detail",
            filters={
                "parent": ss.name,
                "parenttype": "Salary Slip",
                "parentfield": "earnings"
            },
            fields=["salary_component", "amount"]
        )

        allowances = 0.0
        leave_salary = 0.0

        for e in earnings:
            comp = (e.salary_component or "").lower()
            amt = flt(e.amount)

            # basic skip (kyun k ab base se aa raha hai)
            if "basic" in comp:
                continue
            elif "leave" in comp:
                leave_salary += amt
            else:
                allowances += amt

        # ✅ Total Salary = Basic + Allowances
        total_salary = flt(basic + allowances)

        row = {
            "salary_slip_id": ss.name,
            "employee": ss.employee,
            "employee_name": ss.employee_name,
            "designation": ss.designation,
            "payment_days": flt(ss.payment_days),
            "leave_without_pay": flt(ss.leave_without_pay),
            "absent_days": flt(ss.absent_days),

            "basic": basic,
            "allowances": allowances,
            "leave_salary": leave_salary,

            # OT
            "normal_ot_hours": 0.0,
            "normal_ot_salary": 0.0,
            "holiday_ot_salary": 0.0,

            "total_salary": total_salary,
            "gross_pay": 0.0,
            "total_deduction": flt(ss.total_deduction),
            "net_pay": flt(ss.net_pay),
        }

        # ───────── OT CALCULATION ─────────
        ot = frappe.db.sql("""
            SELECT
                COALESCE(SUM(custom_normal_ot), 0) AS normal_ot,
                COALESCE(SUM(custom_holiday_ot), 0) AS holiday_ot
            FROM `tabAttendance`
            WHERE attendance_date BETWEEN %(from_date)s AND %(to_date)s
              AND employee = %(employee)s
        """, {
            "from_date": ss.start_date,
            "to_date": ss.end_date,
            "employee": ss.employee
        }, as_dict=1)[0]

        hourly_rate = flt(basic / 30 / 8) if basic else 0

        row["normal_ot_hours"] = flt(ot["normal_ot"])
        row["normal_ot_salary"] = flt(ot["normal_ot"] * hourly_rate * 1.25)
        row["holiday_ot_salary"] = flt(ot["holiday_ot"] * hourly_rate * 1.5)

        # ✅ Gross Pay = Total Salary + OT
        row["gross_pay"] = flt(
            row["total_salary"] +
            row["normal_ot_salary"] +
            row["holiday_ot_salary"]
        )

        data.append(row)

    return columns, data


# ───────── COLUMNS ─────────
def get_columns():
    return [
        {"label": "Salary Slip", "fieldname": "salary_slip_id", "fieldtype": "Link", "options": "Salary Slip", "width": 140},
        {"label": "Employee", "fieldname": "employee", "fieldtype": "Link", "options": "Employee", "width": 120},
        {"label": "Employee Name", "fieldname": "employee_name", "width": 180},
        {"label": "Designation", "fieldname": "designation", "width": 140},
        {"label": "Payment Days", "fieldname": "payment_days", "fieldtype": "Float", "precision": 1, "width": 110},
        {"label": "Leave Days", "fieldname": "leave_without_pay", "fieldtype": "Float", "precision": 1, "width": 110},
        {"label": "Absent Days", "fieldname": "absent_days", "fieldtype": "Float", "precision": 1, "width": 110},
        {"label": "Basic", "fieldname": "basic", "fieldtype": "Currency", "options": "currency", "width": 130},
        {"label": "Allowances", "fieldname": "allowances", "fieldtype": "Currency", "options": "currency", "width": 130},
        {"label": "Leave Salary", "fieldname": "leave_salary", "fieldtype": "Currency", "options": "currency", "width": 130},
        {"label": "Normal OT Hours", "fieldname": "normal_ot_hours", "fieldtype": "Float", "precision": 2, "width": 120},
        {"label": "Normal OT Salary", "fieldname": "normal_ot_salary", "fieldtype": "Currency", "options": "currency", "width": 140},
        {"label": "Holiday OT Salary", "fieldname": "holiday_ot_salary", "fieldtype": "Currency", "options": "currency", "width": 140},
        {"label": "Total Salary", "fieldname": "total_salary", "fieldtype": "Currency", "options": "currency", "width": 140},
        {"label": "Gross Pay", "fieldname": "gross_pay", "fieldtype": "Currency", "options": "currency", "width": 140},
        {"label": "Total Deduction", "fieldname": "total_deduction", "fieldtype": "Currency", "options": "currency", "width": 140},
        {"label": "Net Pay", "fieldname": "net_pay", "fieldtype": "Currency", "options": "currency", "width": 140},
    ]


# ───────── SALARY SLIP QUERY ─────────
def get_salary_slips(filters):
    query = frappe.qb.from_(salary_slip).select(salary_slip.star)

    if filters.get("docstatus") == "Submitted":
        query = query.where(salary_slip.docstatus == 1)

    if filters.get("from_date"):
        query = query.where(salary_slip.start_date >= filters["from_date"])

    if filters.get("to_date"):
        query = query.where(salary_slip.end_date <= filters["to_date"])

    if filters.get("company"):
        query = query.where(salary_slip.company == filters["company"])

    if filters.get("employee"):
        query = query.where(salary_slip.employee == filters["employee"])

    return query.run(as_dict=1)
