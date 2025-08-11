# Copyright (c) 2025, Aadhil and contributors
# For license information, please see license.txt

import frappe
from frappe.utils import getdate, time_diff_in_hours
from collections import defaultdict, OrderedDict
import calendar

def execute(filters=None):
    columns = get_columns()
    data = get_data(filters)
    return columns, data

def get_columns():
    return [
        {"label": "Month", "fieldname": "month", "fieldtype": "Data", "width": 150},
        {"label": "Emp Code", "fieldname": "employee", "fieldtype": "Link", "options": "Employee", "width": 120},
        {"label": "Emp Name", "fieldname": "employee_name", "fieldtype": "Data", "width": 150},
        {"label": "Total Hours", "fieldname": "total_hours", "fieldtype": "Data", "width": 200},
        {"label": "Project ID", "fieldname": "project_id", "fieldtype": "Data", "width": 200},
    ]

def get_data(filters):
    from_date = getdate(filters.get("from_date"))
    to_date = getdate(filters.get("to_date"))
    employee = filters.get("employee")

    # Build filters
    conditions = {"time": ["between", [from_date, to_date]]}
    if employee:
        conditions["employee"] = employee

    # Get all check-ins
    checkins = frappe.get_all(
        "Employee Checkin",
        fields=["employee", "employee_name", "time", "custom_project"],
        filters=conditions,
        order_by="employee asc, time asc"
    )

    # Group by (employee, month, year)
    month_map = defaultdict(list)
    for c in checkins:
        month_key = (c.employee, c.employee_name, getdate(c.time).month, getdate(c.time).year)
        month_map[month_key].append(c)

    data = []
    for (emp_code, emp_name, month, year), records in month_map.items():
        records_sorted = sorted(records, key=lambda x: x.time)

        # Dictionary for project-wise total hours
        project_hours = defaultdict(float)

        # Group by day
        day_map = defaultdict(list)
        for r in records_sorted:
            day_map[getdate(r.time)].append(r)

        for day, recs in day_map.items():
            recs_sorted = sorted(recs, key=lambda x: x.time)

            # Loop in pairs (check-in, check-out)
            for i in range(0, len(recs_sorted) - 1, 2):
                start_rec = recs_sorted[i]
                end_rec = recs_sorted[i + 1]

                if start_rec.custom_project:
                    hours = time_diff_in_hours(end_rec.time, start_rec.time)
                    project_hours[start_rec.custom_project] += hours

        # Maintain insertion order for matching IDs and hours
        project_hours_ordered = OrderedDict(sorted(project_hours.items()))

        data.append({
            "month": f"{calendar.month_name[month]} {year}",
            "employee": emp_code,
            "employee_name": emp_name,
            "total_hours": ", ".join(str(round(h, 2)) for h in project_hours_ordered.values()) if project_hours_ordered else None,
            "project_id": ", ".join(str(pid) for pid in project_hours_ordered.keys()) if project_hours_ordered else None
        })

    return data
