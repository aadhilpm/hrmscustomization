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
        # Fetch only earnings from Salary Detail child table
        earnings_details = frappe.db.get_all(
            "Salary Detail",
            filters={
                "parent": ss.name,
                "parenttype": "Salary Slip",
                "parentfield": "earnings"
            },
            fields=["salary_component", "amount"]
        )

        basic = 0.0
        allowances = 0.0
        leave_salary = 0.0

        for detail in earnings_details:
            comp = detail.salary_component or ""
            amt = flt(detail.amount or 0)

            comp_lower = comp.lower()
            if "basic" in comp_lower:
                basic = amt
            elif "leave encash" in comp_lower or "leave salary" in comp_lower:
                leave_salary = amt
            else:
                allowances += amt

        row = {
            "salary_slip_id": ss.name,
            "employee": ss.employee,
            "employee_name": ss.employee_name,
            "branch": ss.branch,
            "department": ss.department,
            "designation": ss.designation,
            "company": ss.company,
            "start_date": ss.start_date,
            "end_date": ss.end_date,
            "payment_days": flt(ss.payment_days),
            "leave_without_pay": flt(ss.leave_without_pay),
            "absent_days": flt(ss.absent_days),
            "basic": basic,
            "allowances": allowances,
            "leave_salary": leave_salary,
            "gross_pay": flt(ss.gross_pay),
            "total_deduction": flt(ss.total_deduction),
            "net_pay": flt(ss.net_pay),

            # OT defaults
            "normal_ot_hours": 0.0,
            "normal_ot_salary": 0.0,
            "holiday_ot_salary": 0.0,
            "special_ot_salary": 0.0,
            "total_ot_salary": 0.0,
            "total_salary": 0.0,  # new field
        }

        # ─────────────────────── OT Calculation ───────────────────────
        ot_data = frappe.db.sql("""
            SELECT
                COALESCE(SUM(custom_normal_ot), 0) AS normal_ot,
                COALESCE(SUM(custom_holiday_ot), 0) AS holiday_ot,
                COALESCE(SUM(custom_special_ot), 0) AS special_ot
            FROM `tabAttendance`
            WHERE attendance_date BETWEEN %(from_date)s AND %(to_date)s
            AND employee = %(employee)s
        """, {
            "from_date": ss.start_date,
            "to_date": ss.end_date,
            "employee": ss.employee
        }, as_dict=1)

        ot = ot_data[0] if ot_data else {}

        normal_ot_hours = flt(ot.get("normal_ot") or 0)
        holiday_ot_hours = flt(ot.get("holiday_ot") or 0)
        special_ot_hours = flt(ot.get("special_ot") or 0)

        # Hourly rate = basic / 30 days / 8 hours (common in many Gulf companies)
        # You can change 30 → 26 if your company uses 26 working days
        hourly_rate = flt(basic / 30 / 8) if basic > 0 else 0.0

        row["normal_ot_hours"]   = normal_ot_hours
        row["normal_ot_salary"]  = flt(normal_ot_hours * hourly_rate * 1.25)   # 125% for normal OT
        row["holiday_ot_salary"] = flt(holiday_ot_hours * hourly_rate * 1.5)   # 150% for holiday
        row["special_ot_salary"] = flt(special_ot_hours * hourly_rate * 1.5)   # assuming same as holiday

        row["total_ot_salary"] = flt(
            row["normal_ot_salary"] +
            row["holiday_ot_salary"] +
            row["special_ot_salary"]
        )

        # Total Salary = standard gross pay + overtime (since OT is calculated separately)
        row["total_salary"] = flt(ss.gross_pay) + row["total_ot_salary"]

        data.append(row)

    # ─────────────────────── TOTAL ROW ───────────────────────
    total_row = {
        "employee_name": "<b>TOTAL</b>",
        "payment_days": sum(flt(r["payment_days"]) for r in data),
        "leave_without_pay": sum(flt(r["leave_without_pay"]) for r in data),
        "absent_days": sum(flt(r["absent_days"]) for r in data),
        "basic": sum(flt(r["basic"]) for r in data),
        "allowances": sum(flt(r["allowances"]) for r in data),
        "leave_salary": sum(flt(r["leave_salary"]) for r in data),
        "gross_pay": sum(flt(r["gross_pay"]) for r in data),
        "total_deduction": sum(flt(r["total_deduction"]) for r in data),
        "net_pay": sum(flt(r["net_pay"]) for r in data),
        "normal_ot_hours": sum(flt(r["normal_ot_hours"]) for r in data),
        "normal_ot_salary": sum(flt(r["normal_ot_salary"]) for r in data),
        "holiday_ot_salary": sum(flt(r["holiday_ot_salary"]) for r in data),
        "special_ot_salary": sum(flt(r["special_ot_salary"]) for r in data),
        "total_ot_salary": sum(flt(r["total_ot_salary"]) for r in data),
        "total_salary": sum(flt(r["total_salary"]) for r in data),
    }

    data.append(total_row)

    return columns, data


def get_columns():
    return [
        {"label": "Salary Slip", "fieldname": "salary_slip_id", "fieldtype": "Link", "options": "Salary Slip", "width": 140},
        {"label": "Employee", "fieldname": "employee", "fieldtype": "Link", "options": "Employee", "width": 130},
        {"label": "Employee Name", "fieldname": "employee_name", "width": 180},
        {"label": "Designation", "fieldname": "designation", "width": 140},
        {"label": "Payment Days", "fieldname": "payment_days", "fieldtype": "Float", "width": 110, "precision": 1},
        {"label": "Leave Days", "fieldname": "leave_without_pay", "fieldtype": "Float", "width": 110, "precision": 1},
        {"label": "Absent Days", "fieldname": "absent_days", "fieldtype": "Float", "width": 110, "precision": 1},
        {"label": "Basic", "fieldname": "basic", "fieldtype": "Currency", "width": 130, "options": "currency"},
        {"label": "Allowances", "fieldname": "allowances", "fieldtype": "Currency", "width": 130, "options": "currency"},
        {"label": "Leave Salary", "fieldname": "leave_salary", "fieldtype": "Currency", "width": 130, "options": "currency"},
        {"label": "Gross Pay", "fieldname": "gross_pay", "fieldtype": "Currency", "width": 130, "options": "currency"},
        {"label": "Total Deduction", "fieldname": "total_deduction", "fieldtype": "Currency", "width": 130, "options": "currency"},
        {"label": "Net Pay", "fieldname": "net_pay", "fieldtype": "Currency", "width": 130, "options": "currency"},
        {"label": "Normal OT Hours", "fieldname": "normal_ot_hours", "fieldtype": "Float", "width": 120, "precision": 2},
        {"label": "Normal OT Salary", "fieldname": "normal_ot_salary", "fieldtype": "Currency", "width": 140, "options": "currency"},
        {"label": "Holiday OT Salary", "fieldname": "holiday_ot_salary", "fieldtype": "Currency", "width": 140, "options": "currency"},
        {"label": "Special OT Salary", "fieldname": "special_ot_salary", "fieldtype": "Currency", "width": 140, "options": "currency"},
        {"label": "Total OT Salary", "fieldname": "total_ot_salary", "fieldtype": "Currency", "width": 140, "options": "currency"},
        {"label": "Total Salary", "fieldname": "total_salary", "fieldtype": "Currency", "width": 150, "options": "currency"},
    ]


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