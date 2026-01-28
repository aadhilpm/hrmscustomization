import frappe
from frappe.utils import flt
import erpnext

salary_slip = frappe.qb.DocType("Salary Slip")
salary_detail = frappe.qb.DocType("Salary Detail")


def execute(filters=None):
    if not filters:
        filters = {}

    currency = filters.get("currency")
    company_currency = erpnext.get_company_currency(filters.get("company"))

    salary_slips = get_salary_slips(filters)
    if not salary_slips:
        return [], []

    columns = get_columns()

    data = []
    for ss in salary_slips:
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
            "payment_days": flt(ss.payment_days, 2),
            "leave_without_pay": flt(ss.leave_without_pay, 2),
            "absent_days": flt(ss.absent_days, 2),
            "basic": flt(ss.basic, 2),
            "allowances": flt(ss.allowances, 2),
            "leave_salary": flt(ss.leave_salary, 2),
            "gross_pay": flt(ss.gross_pay, 2),
            "total_deduction": flt(ss.total_deduction, 2),
            "net_pay": flt(ss.net_pay, 2),
            # OT Fields
            "normal_ot_hours": 0.0,
            "normal_ot_salary": 0.0,
            "holiday_ot_salary": 0.0,
            "special_ot_salary": 0.0,
            "total_ot_salary": 0.0,
        }

        # 🔹 OT Data from Attendance
        ot_data = frappe.db.sql("""
            SELECT
                SUM(IFNULL(custom_normal_ot,0)) AS normal_ot,
                SUM(IFNULL(custom_holiday_ot,0)) AS holiday_ot,
                SUM(IFNULL(custom_special_ot,0)) AS special_ot
            FROM `tabAttendance`
            WHERE attendance_date BETWEEN %(from_date)s AND %(to_date)s
                AND employee = %(employee)s
        """, {"from_date": ss.start_date, "to_date": ss.end_date, "employee": ss.employee}, as_dict=1)

        if ot_data:
            ot = ot_data[0]
            hourly_rate = flt(row['basic'] / 30 / 8, 2) if row['basic'] else 0

            row['normal_ot_hours'] = flt(ot.normal_ot, 2)
            row['normal_ot_salary'] = flt(ot.normal_ot * hourly_rate, 2)
            row['holiday_ot_salary'] = flt(ot.holiday_ot * 100, 2)
            row['special_ot_salary'] = flt(ot.special_ot * 100, 2)
            row['total_ot_salary'] = flt(row['normal_ot_salary'] + row['holiday_ot_salary'] + row['special_ot_salary'], 2)

        data.append(row)

    # 🔹 TOTAL Row
    total_row = {
        'employee_name': '<strong>TOTAL</strong>',
        'payment_days': sum(flt(r.get('payment_days',0)) for r in data),
        'leave_without_pay': sum(flt(r.get('leave_without_pay',0)) for r in data),
        'absent_days': sum(flt(r.get('absent_days',0)) for r in data),
        'basic': sum(flt(r.get('basic',0)) for r in data),
        'allowances': sum(flt(r.get('allowances',0)) for r in data),
        'leave_salary': sum(flt(r.get('leave_salary',0)) for r in data),
        'gross_pay': sum(flt(r.get('gross_pay',0)) for r in data),
        'total_deduction': sum(flt(r.get('total_deduction',0)) for r in data),
        'net_pay': sum(flt(r.get('net_pay',0)) for r in data),
        'normal_ot_hours': sum(flt(r.get('normal_ot_hours',0)) for r in data),
        'normal_ot_salary': sum(flt(r.get('normal_ot_salary',0)) for r in data),
        'holiday_ot_salary': sum(flt(r.get('holiday_ot_salary',0)) for r in data),
        'special_ot_salary': sum(flt(r.get('special_ot_salary',0)) for r in data),
        'total_ot_salary': sum(flt(r.get('total_ot_salary',0)) for r in data),
    }
    data.append(total_row)

    return columns, data


# ---------------- COLUMNS ----------------
def get_columns():
    return [
        {"label": "Salary Slip ID", "fieldname": "salary_slip_id", "fieldtype": "Link", "options": "Salary Slip", "width": 120},
        {"label": "Employee", "fieldname": "employee", "fieldtype": "Link", "options": "Employee", "width": 120},
        {"label": "Employee Name", "fieldname": "employee_name", "width": 160},
        {"label": "Designation", "fieldname": "designation", "width": 120},
        {"label": "Payment Days", "fieldname": "payment_days", "fieldtype": "Float", "width": 100},
        {"label": "Leave Days", "fieldname": "leave_without_pay", "fieldtype": "Float", "width": 100},
        {"label": "Absent Days", "fieldname": "absent_days", "fieldtype": "Float", "width": 100},
        {"label": "Basic", "fieldname": "basic", "fieldtype": "Currency", "width": 120},
        {"label": "Allowances", "fieldname": "allowances", "fieldtype": "Currency", "width": 120},
        {"label": "Leave Salary", "fieldname": "leave_salary", "fieldtype": "Currency", "width": 120},
        {"label": "Gross Pay", "fieldname": "gross_pay", "fieldtype": "Currency", "width": 120},
        {"label": "Total Deduction", "fieldname": "total_deduction", "fieldtype": "Currency", "width": 120},
        {"label": "Net Pay", "fieldname": "net_pay", "fieldtype": "Currency", "width": 120},
        {"label": "Normal OT Hours", "fieldname": "normal_ot_hours", "fieldtype": "Float", "width": 100},
        {"label": "Normal OT Salary", "fieldname": "normal_ot_salary", "fieldtype": "Currency", "width": 120},
        {"label": "Holiday OT Salary", "fieldname": "holiday_ot_salary", "fieldtype": "Currency", "width": 120},
        {"label": "Special OT Salary", "fieldname": "special_ot_salary", "fieldtype": "Currency", "width": 120},
        {"label": "Total OT Salary", "fieldname": "total_ot_salary", "fieldtype": "Currency", "width": 120},
    ]


# ---------------- FETCH SALARY SLIPS ----------------
def get_salary_slips(filters):
    query = frappe.qb.from_(salary_slip).select(salary_slip.star)

    if filters.get("docstatus") == "Submitted":
        query = query.where(salary_slip.docstatus == 1)

    if filters.get("from_date"):
        query = query.where(salary_slip.start_date >= filters.get("from_date"))
    if filters.get("to_date"):
        query = query.where(salary_slip.end_date <= filters.get("to_date"))
    if filters.get("company"):
        query = query.where(salary_slip.company == filters.get("company"))
    if filters.get("employee"):
        query = query.where(salary_slip.employee == filters.get("employee"))

    return query.run(as_dict=1)