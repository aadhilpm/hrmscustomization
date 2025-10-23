# Copyright (c) 2025, Aadhil and contributors
# For license information, please see license.txt

import frappe
from frappe.utils import getdate, get_datetime, add_days, time_diff_in_hours
from collections import defaultdict, OrderedDict

def execute(filters=None):
    columns = get_columns()
    data = get_data(filters)
    return columns, data


def get_columns():
    return [
        {"label": "Date", "fieldname": "date", "fieldtype": "Date", "width": 100},
        {"label": "Emp Code", "fieldname": "employee", "fieldtype": "Link", "options": "Employee", "width": 120},
        {"label": "Emp Name", "fieldname": "employee_name", "fieldtype": "Data", "width": 150},
        {"label": "Time In", "fieldname": "time_in", "fieldtype": "Time", "width": 100},
        {"label": "Time Out", "fieldname": "time_out", "fieldtype": "Time", "width": 100},
        {"label": "Project IN", "fieldname": "project_in", "fieldtype": "Data", "width": 150},
        {"label": "Project OUT", "fieldname": "project_out", "fieldtype": "Data", "width": 150},
        {"label": "Total Hours", "fieldname": "total_hours", "fieldtype": "Data", "width": 120},
        {"label": "OT Hours", "fieldname": "ot_hours", "fieldtype": "Data", "width": 100},
    ]


def format_hours_as_time(hours):
    """Convert float hours into HH:MM format"""
    if hours is None:
        return None
    total_minutes = int(hours * 60)
    hh, mm = divmod(total_minutes, 60)
    return f"{hh:02d}:{mm:02d}"


def get_data(filters):
    from_date = getdate(filters.get("from_date"))
    to_date = getdate(filters.get("to_date"))
    employee = filters.get("employee")

    # Build filters for checkins
    conditions = {"time": ["between", [from_date, to_date]]}
    if employee:
        conditions["employee"] = employee

    checkins = frappe.get_all(
        "Employee Checkin",
        fields=["employee", "employee_name", "time", "log_type", "custom_project"],
        filters=conditions,
        order_by="employee asc, time asc"
    )

    # Group checkins by (employee, date)
    checkin_map = {}
    employees_in_data = set()
    for c in checkins:
        employees_in_data.add((c.employee, c.employee_name))
        date_str = str(getdate(c.time))
        checkin_map.setdefault((c.employee, date_str), []).append(c)

    # Get employee list with OT eligibility (custom field)
    employee_ot_map = {}
    if employee:
        emp_doc = frappe.get_doc("Employee", employee)
        employee_list = [(emp_doc.name, emp_doc.employee_name)]
        employee_ot_map[emp_doc.name] = emp_doc.get("custom_overtime_eligible", 0)
    else:
        emp_names = [emp for emp, _ in employees_in_data]
        if emp_names:
            for emp in frappe.get_all(
                "Employee",
                fields=["name", "employee_name", "custom_overtime_eligible"],
                filters={"name": ["in", emp_names]}
            ):
                employee_ot_map[emp.name] = emp.custom_overtime_eligible
        employee_list = sorted(list(employees_in_data))

    # Prepare data
    data = []
    for emp_code, emp_name in employee_list:
        current_date = from_date
        ot_eligible = employee_ot_map.get(emp_code, 0)
        while current_date <= to_date:
            date_str = str(current_date)
            time_in, time_out = None, None
            project_in, project_out = None, None
            project_hours = defaultdict(float)

            if (emp_code, date_str) in checkin_map:
                records = sorted(checkin_map[(emp_code, date_str)], key=lambda x: x.time)

                in_time = None
                current_project = None

                for rec in records:
                    if rec.log_type == "IN":
                        in_time = get_datetime(rec.time)
                        current_project = rec.custom_project
                        if not time_in:  # first IN of the day
                            time_in = in_time.time()
                            project_in = current_project
                    elif rec.log_type == "OUT" and in_time:
                        out_time = get_datetime(rec.time)
                        time_out = out_time.time()  # last OUT of the day
                        project_out = rec.custom_project
                        hours = time_diff_in_hours(out_time, in_time)
                        if current_project:
                            project_hours[current_project] += hours
                        in_time = None
                        current_project = None

            project_hours_ordered = OrderedDict(sorted(project_hours.items()))

            # Calculate total hours (deduct 0.5 hrs for all employees)
            total_hours = sum(project_hours_ordered.values()) if project_hours_ordered else 0
            if total_hours > 0.5:
                total_hours -= 0.5  # Deduct 30 minutes
            formatted_total_hours = format_hours_as_time(total_hours)

            # Calculate OT hours (no deduction)
            ot_hours = 0
            if ot_eligible and total_hours and total_hours > 9:
                # OT based on actual total without deduction
                actual_total_hours = sum(project_hours_ordered.values())
                ot_hours = round(actual_total_hours - 8.5, 2)
            formatted_ot_hours = format_hours_as_time(ot_hours) if ot_hours > 0 else "00:00"

            data.append({
                "date": current_date,
                "employee": emp_code,
                "employee_name": emp_name,
                "time_in": time_in,
                "time_out": time_out,
                "project_in": project_in,
                "project_out": project_out,
                "total_hours": formatted_total_hours,
                "ot_hours": formatted_ot_hours,
                "project_id": ", ".join(str(pid) for pid in project_hours_ordered.keys()) if project_hours_ordered else None
            })

            current_date = add_days(current_date, 1)

    return data
