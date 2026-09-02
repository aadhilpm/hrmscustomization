import frappe
from frappe.utils import flt

salary_slip = frappe.qb.DocType("Salary Slip")
employee = frappe.qb.DocType("Employee")

def execute(filters=None):
    if not filters:
        filters = {}

    columns = get_columns()
    data = []

    salary_slips = get_salary_slips(filters)
    if not salary_slips:
        return columns, data

    totals = frappe._dict({
        "net_salary_payment_days": 0.0,
        "additional_salary": 0.0  # Totals mein additional salary add ki
    })

    for ss in salary_slips:
        # ───────── PAYMENT DAYS (CAP AT 30) ─────────
        payment_days = min(flt(ss.payment_days), 30)

        ssa_list = frappe.get_all(
            "Salary Structure Assignment",
            filters={
                "employee": ss.employee,
                "docstatus": 1,
                "from_date": ["<=", ss.end_date]
            },
            fields=[
                "base",
                "custom_hra",
                "custom_living_allowance",
                "custom_food_allowance",
                "custom_telephone_allowance",
                "custom_special_allowance",
                "custom_other_allowance",
                "custom_project_allowance",
                "custom_fuel_allowance",
                "custom_total_salary"  
            ],
            order_by="from_date desc",
            limit=1
        )

        ssa = ssa_list[0] if ssa_list else {}

        # Basic and Allowances (Total of all 8 allowances)
        basic = flt(ssa.get("base"))
        allowances = (
            flt(ssa.get("custom_hra")) +
            flt(ssa.get("custom_living_allowance")) +
            flt(ssa.get("custom_food_allowance")) +
            flt(ssa.get("custom_telephone_allowance")) +
            flt(ssa.get("custom_special_allowance")) +
            flt(ssa.get("custom_other_allowance")) +
            flt(ssa.get("custom_project_allowance")) +
            flt(ssa.get("custom_fuel_allowance"))
        )

        # Total Salary directly from SSA
        total_salary = flt(ssa.get("custom_total_salary"))

        # ───────── ADDITIONAL SALARY (Earnings Only) ─────────
        additional_salary_amt = frappe.db.sql("""
            SELECT COALESCE(SUM(ads.amount), 0)
            FROM `tabAdditional Salary` ads
            JOIN `tabSalary Component` sc ON sc.name = ads.salary_component
            WHERE ads.employee = %s
            AND ads.docstatus = 1
            AND sc.type = 'Earning'
            AND ads.payroll_date BETWEEN %s AND %s
        """, (ss.employee, ss.start_date, ss.end_date))[0][0] or 0

        # ───────── LEAVE SALARY (From Salary Slip) ─────────
        leave_salary = frappe.db.sql("""
            SELECT COALESCE(SUM(amount), 0)
            FROM `tabSalary Detail`
            WHERE parent = %s
              AND parenttype = 'Salary Slip'
              AND parentfield = 'earnings'
              AND LOWER(salary_component) LIKE '%%leave%%'
        """, (ss.name,))[0][0] or 0

        # ───────── OT CALCULATION ─────────
        ot = frappe.db.sql("""
            SELECT
                COALESCE(SUM(custom_normal_ot), 0) AS normal_ot,
                COALESCE(SUM(CASE WHEN custom_holiday_ot > 0 THEN 1 ELSE 0 END), 0) AS holiday_ot_days
            FROM `tabAttendance`
            WHERE attendance_date BETWEEN %(from)s AND %(to)s
            AND employee = %(employee)s
        """, {
            "from": ss.start_date,
            "to": ss.end_date,
            "employee": ss.employee
        }, as_dict=True)[0]

        # Normal OT Salary = Normal OT Hours * (Total Salary / 30 / 8)
        normal_ot_salary = flt(
            ot["normal_ot"] * (total_salary / 30 / 8)
        ) if total_salary else 0

        # Holiday OT Salary = Holiday OT Days * 100
        holiday_ot_salary = flt(
            ot["holiday_ot_days"] * 100
        )
        
        # ───────── CALCULATIONS ─────────
        # Net Salary based on payment days
        net_salary_payment_days = flt(
            (total_salary / 30) * payment_days
        ) if total_salary else 0

        # Gross Pay = Payment Days Salary + OT + Leave Salary + Additional Salary
        gross_pay = flt(
            net_salary_payment_days +
            normal_ot_salary +
            holiday_ot_salary +
            flt(leave_salary) +
            flt(additional_salary_amt) # Gross pay mein add kiya
        )

        row = {
            "salary_slip_id": ss.name,
            "employee": ss.employee,
            "employee_name": ss.employee_name,
            "payment_days": payment_days,
            "leave_without_pay": flt(ss.leave_without_pay),
            "absent_days": flt(ss.absent_days),
            "basic": basic,
            "allowances": allowances,
            "additional_salary": flt(additional_salary_amt), # Row data mein inject kiya
            "leave_salary": flt(leave_salary),
            "normal_ot_hours": flt(ot["normal_ot"]),
            "normal_ot_salary": normal_ot_salary,
            "holiday_ot_salary": holiday_ot_salary,
            "total_salary": total_salary,
            "gross_pay": gross_pay,
            "net_salary_payment_days": net_salary_payment_days,
            "total_deduction": flt(ss.total_deduction),
            "net_pay": flt(ss.net_pay),
        }

        data.append(row)
        totals.net_salary_payment_days += net_salary_payment_days
        totals.additional_salary += flt(additional_salary_amt)

    return columns, data, {"totals": totals, "filters": filters}


def get_columns():
    return [
        {"label": "Salary Slip", "fieldname": "salary_slip_id", "fieldtype": "Link", "options": "Salary Slip", "width": 140},
        {"label": "Employee", "fieldname": "employee", "fieldtype": "Link", "options": "Employee", "width": 120},
        {"label": "Employee Name", "fieldname": "employee_name", "width": 180},

        {"label": "Payment Days", "fieldname": "payment_days", "fieldtype": "Float", "precision": 1, "width": 100},
        {"label": "Leave Days", "fieldname": "leave_without_pay", "fieldtype": "Float", "precision": 1, "width": 100},
        {"label": "Absent Days", "fieldname": "absent_days", "fieldtype": "Float", "precision": 1, "width": 100},

        {"label": "Basic", "fieldname": "basic", "fieldtype": "Currency", "width": 120},
        {"label": "Allowances", "fieldname": "allowances", "fieldtype": "Currency", "width": 120},
        {"label": "Additional Salary", "fieldname": "additional_salary", "fieldtype": "Currency", "width": 140}, # Naya column add kiya
        {"label": "Leave Salary", "fieldname": "leave_salary", "fieldtype": "Currency", "width": 120},

        {"label": "Normal OT Hours", "fieldname": "normal_ot_hours", "fieldtype": "Float", "precision": 2, "width": 120},
        {"label": "Normal OT Salary", "fieldname": "normal_ot_salary", "fieldtype": "Currency", "width": 140},
        {"label": "Holiday OT Salary", "fieldname": "holiday_ot_salary", "fieldtype": "Currency", "width": 140},

        {"label": "Total Salary", "fieldname": "total_salary", "fieldtype": "Currency", "width": 130},
        {"label": "Gross Pay", "fieldname": "gross_pay", "fieldtype": "Currency", "width": 130},
        {"label": "Net Salary (Payment Days)", "fieldname": "net_salary_payment_days", "fieldtype": "Currency", "width": 170},

        {"label": "Total Deduction", "fieldname": "total_deduction", "fieldtype": "Currency", "width": 130},
        {"label": "Net Pay", "fieldname": "net_pay", "fieldtype": "Currency", "width": 130},
    ]


def get_salary_slips(filters):
    query = (
        frappe.qb.from_(salary_slip)
        .join(employee)
        .on(salary_slip.employee == employee.name)
        .select(salary_slip.star)
    )

    if filters.get("docstatus"):
        status_map = {"Draft": 0, "Submitted": 1, "Cancelled": 2}
        query = query.where(salary_slip.docstatus == status_map.get(filters["docstatus"]))

    if filters.get("from_date"):
        query = query.where(salary_slip.start_date >= filters["from_date"])
    if filters.get("to_date"):
        query = query.where(salary_slip.end_date <= filters["to_date"])
    if filters.get("employee"):
        query = query.where(salary_slip.employee == filters["employee"])
    if filters.get("company"):
        query = query.where(salary_slip.company == filters["company"])

    return query.run(as_dict=True)