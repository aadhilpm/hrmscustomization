# Copyright (c) 2026, Aadhil and contributors
# For license information, please see license.txt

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
        "gross_pay": 0.0,
        "net_pay": 0.0
    })

    for ss in salary_slips:
<<<<<<< HEAD

        # ───────── 1. PAYMENT DAYS (CAP AT 30) ─────────
        payment_days = min(flt(ss.payment_days), 30)

        # ───────── 2. SALARY STRUCTURE ASSIGNMENT ─────────
        ssa = frappe.db.get_value(
=======
        # ───────── PAYMENT DAYS (CAP AT 30) ─────────
        payment_days = min(flt(ss.payment_days), 30)

        # ───────── SALARY STRUCTURE ASSIGNMENT ─────────
        # Yahan humne ss.end_date use kiya hai taake date overlap ka masla na ho
        ssa_list = frappe.get_all(
>>>>>>> fcec6cb (report fix)
            "Salary Structure Assignment",
            filters={
                "employee": ss.employee,
                "docstatus": 1,
                "from_date": ["<=", ss.end_date]
            },
            fields=[
                "base",
                "custom_living_allowance",
                "custom_food_allowance",
                "custom_telephone_allowance",
                "custom_special_allowance",
                "custom_other_allowance",
                "custom_total_salary"  # Aapki btai hui field
            ],
            order_by="from_date desc",
            limit=1
        )

        ssa = ssa_list[0] if ssa_list else {}

        # Basic aur Allowances fetch karna
        basic = flt(ssa.get("base"))
        allowances = (
            flt(ssa.get("custom_living_allowance")) +
            flt(ssa.get("custom_food_allowance")) +
            flt(ssa.get("custom_telephone_allowance")) +
            flt(ssa.get("custom_special_allowance")) +
            flt(ssa.get("custom_other_allowance")) +
            flt(ssa.get("custom_hra")) +
            flt(ssa.get("custom_performance_allowance")) +
            flt(ssa.get("custom_fuel_allowance")) +
            flt(ssa.get("custom_project_allowance")) +
            flt(ssa.get("leave_encashment_amount_per_day")) +
            flt(ssa.get("variable"))
        )

<<<<<<< HEAD
        # ───────── 3. LEAVE SALARY ─────────
=======
        # Total Salary direct SSA ki field se
        total_salary = flt(ssa.get("custom_total_salary"))

        # ───────── LEAVE SALARY (From Salary Slip) ─────────
>>>>>>> fcec6cb (report fix)
        leave_salary = frappe.db.sql("""
            SELECT COALESCE(SUM(amount), 0)
            FROM `tabSalary Detail`
            WHERE parent = %s
              AND parenttype = 'Salary Slip'
              AND parentfield = 'earnings'
              AND LOWER(salary_component) LIKE '%%leave%%'
        """, (ss.name,))[0][0] or 0

<<<<<<< HEAD
        leave_salary = flt(leave_salary)
        total_salary = flt(basic + allowances)

        # ───────── 4. OT LOGIC ─────────
        ot_data = frappe.db.sql("""
=======
        # ───────── OT CALCULATION ─────────
        ot = frappe.db.sql("""
>>>>>>> fcec6cb (report fix)
            SELECT
                COALESCE(SUM(custom_normal_ot), 0) AS normal_ot_hours,
                COUNT(CASE WHEN IFNULL(custom_holiday_ot, 0) > 0 THEN 1 END) AS holiday_ot_days
            FROM `tabAttendance`
            WHERE attendance_date BETWEEN %(from)s AND %(to)s
              AND employee = %(employee)s
        """, {
            "from": ss.start_date,
            "to": ss.end_date,
            "employee": ss.employee
        }, as_dict=True)[0]

<<<<<<< HEAD
        hourly_rate = flt(total_salary / 30 / 8)

        normal_ot_salary = flt(ot_data["normal_ot_hours"] * hourly_rate)
        holiday_ot_salary = flt(ot_data["holiday_ot_days"] * 100)

        # ───────── 5. FINAL CALCULATIONS ─────────
        net_salary_payment_days = flt((total_salary / 30) * payment_days) if total_salary else 0

        # ✅ Gross Pay direct from Salary Slip
        gross_pay = flt(ss.gross_pay)

        total_deduction = flt(ss.total_deduction)
        calculated_net_pay = gross_pay - total_deduction
=======
        # OT Calculation Basic pay par base karti hai (30 din / 8 ghante)
        hourly_rate = flt(basic / 30 / 8) if basic else 0
        normal_ot_salary = flt(ot["normal_ot"] * hourly_rate * 1.25)
        holiday_ot_salary = flt(ot["holiday_ot"] * hourly_rate * 1.5)

        # ───────── CALCULATIONS ─────────
        # Net Salary base on payment days
        net_salary_payment_days = flt(
            (total_salary / 30) * payment_days
        ) if total_salary else 0

        # Gross Pay = Payment Days ki salary + OT + Leave Salary
        gross_pay = flt(
            net_salary_payment_days +
            normal_ot_salary +
            holiday_ot_salary +
            flt(leave_salary)
        )
>>>>>>> fcec6cb (report fix)

        row = {
            "salary_slip_id": ss.name,
            "employee": ss.employee,
            "employee_name": ss.employee_name,
            "payment_days": payment_days,
            "leave_without_pay": flt(ss.leave_without_pay),
            "absent_days": flt(ss.absent_days),
            "basic": basic,
            "allowances": allowances,
<<<<<<< HEAD
            "leave_salary": leave_salary,
            "normal_ot_hours": flt(ot_data["normal_ot_hours"]),
=======
            "leave_salary": flt(leave_salary),
            "normal_ot_hours": flt(ot["normal_ot"]),
>>>>>>> fcec6cb (report fix)
            "normal_ot_salary": normal_ot_salary,
            "holiday_ot_salary": holiday_ot_salary,
            "total_salary": total_salary,
            "gross_pay": gross_pay,
            "net_salary_payment_days": net_salary_payment_days,
<<<<<<< HEAD
            "total_deduction": total_deduction,
            "net_pay": calculated_net_pay,
=======
            "total_deduction": flt(ss.total_deduction),
            "net_pay": flt(ss.net_pay),
>>>>>>> fcec6cb (report fix)
        }

        data.append(row)

        totals.net_salary_payment_days += net_salary_payment_days
        totals.gross_pay += gross_pay
        totals.net_pay += calculated_net_pay

    return columns, data, {"totals": totals, "filters": filters}

<<<<<<< HEAD

=======
>>>>>>> fcec6cb (report fix)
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
        {"label": "Leave Salary", "fieldname": "leave_salary", "fieldtype": "Currency", "width": 120},
        {"label": "Normal OT Hours", "fieldname": "normal_ot_hours", "fieldtype": "Float", "precision": 2, "width": 120},
        {"label": "Normal OT Salary", "fieldname": "normal_ot_salary", "fieldtype": "Currency", "width": 140},
        {"label": "Holiday OT Salary", "fieldname": "holiday_ot_salary", "fieldtype": "Currency", "width": 140},
        {"label": "Total Salary", "fieldname": "total_salary", "fieldtype": "Currency", "width": 130},
        {"label": "Gross Pay", "fieldname": "gross_pay", "fieldtype": "Currency", "width": 130},
        {"label": "Net Salary (Days)", "fieldname": "net_salary_payment_days", "fieldtype": "Currency", "width": 170},
        {"label": "Total Deduction", "fieldname": "total_deduction", "fieldtype": "Currency", "width": 130},
        {"label": "Net Pay", "fieldname": "net_pay", "fieldtype": "Currency", "width": 130},
    ]

<<<<<<< HEAD

=======
>>>>>>> fcec6cb (report fix)
def get_salary_slips(filters):
    query = (
        frappe.qb.from_(salary_slip)
        .join(employee)
        .on(salary_slip.employee == employee.name)
        .select(salary_slip.star)
    )

    if filters.get("docstatus"):
        status_map = {"Draft": 0, "Submitted": 1, "Cancelled": 2}
<<<<<<< HEAD
        query = query.where(salary_slip.docstatus == status_map.get(filters["docstatus"], 1))
=======
        query = query.where(salary_slip.docstatus == status_map.get(filters["docstatus"]))
>>>>>>> fcec6cb (report fix)

    if filters.get("from_date"):
        query = query.where(salary_slip.start_date >= filters["from_date"])
    if filters.get("to_date"):
        query = query.where(salary_slip.end_date <= filters["to_date"])
<<<<<<< HEAD
    if filters.get("company"):
        query = query.where(salary_slip.company == filters["company"])
    if filters.get("employee"):
        query = query.where(salary_slip.employee == filters["employee"])
    if filters.get("department"):
        query = query.where(salary_slip.department == filters["department"])
    if filters.get("designation"):
        query = query.where(salary_slip.designation == filters["designation"])
    if filters.get("branch"):
        query = query.where(salary_slip.branch == filters["branch"])
    if filters.get("salary_mode"):
        query = query.where(employee.salary_mode == filters["salary_mode"])
=======
    if filters.get("employee"):
        query = query.where(salary_slip.employee == filters["employee"])
    if filters.get("company"):
        query = query.where(salary_slip.company == filters["company"])
>>>>>>> fcec6cb (report fix)

    return query.run(as_dict=True)