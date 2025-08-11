import frappe
from frappe import _
from frappe.utils import getdate, formatdate


def execute(filters=None):
    columns = get_columns()
    data = get_data(filters)
    
    return columns, data


def get_columns():
    """Define the columns for the Employee Checkin Report"""
    columns = [
        {
            "label": _("Employee Code"),
            "fieldname": "employee",
            "fieldtype": "Link",
            "options": "Employee",
            "width": 120
        },
        {
            "label": _("Employee Name"),
            "fieldname": "employee_name",
            "fieldtype": "Data",
            "width": 180
        },
        {
            "label": _("Date"),
            "fieldname": "attendance_date",
            "fieldtype": "Date",
            "width": 100
        },
        {
            "label": _("Time In"),
            "fieldname": "in_time",
            "fieldtype": "Time",
            "width": 100
        },
        {
            "label": _("Time Out"),
            "fieldname": "out_time",
            "fieldtype": "Time",
            "width": 100
        },
        {
            "label": _("Shift"),
            "fieldname": "shift",
            "fieldtype": "Link",
            "options": "Shift Type",
            "width": 120
        },
        {
            "label": _("Project"),
            "fieldname": "custom_project",
            "fieldtype": "Link",
            "options": "Project",
            "width": 150
        },
        {
            "label": _("Status"),
            "fieldname": "status",
            "fieldtype": "Data",
            "width": 100
        },
        {
            "label": _("Working Hours"),
            "fieldname": "working_hours",
            "fieldtype": "Float",
            "width": 100,
            "precision": 2
        },
        {
            "label": _("Coordinates"),
            "fieldname": "coordinates",
            "fieldtype": "Data",
            "width": 200
        }
    ]
    
    return columns


def get_data(filters):
    """Fetch attendance data with employee details"""
    conditions = get_conditions(filters)
    
    data = frappe.db.sql(f"""
        SELECT 
            a.employee,
            e.employee_name,
            a.attendance_date,
            a.in_time,
            a.out_time,
            a.shift,
            a.custom_project,
            a.status,
            a.working_hours,
            CASE 
                WHEN ei.custom_latitude IS NOT NULL AND ei.custom_longitude IS NOT NULL 
                THEN CONCAT(ei.custom_latitude, ', ', ei.custom_longitude)
                ELSE ''
            END as coordinates
        FROM `tabAttendance` a
        LEFT JOIN `tabEmployee` e ON a.employee = e.name
        LEFT JOIN `tabEmployee Checkin` ei ON (
            ei.employee = a.employee 
            AND DATE(ei.time) = a.attendance_date
            AND ei.log_type = 'IN'
        )
        WHERE a.docstatus = 1 {conditions}
        ORDER BY a.attendance_date DESC, a.employee
    """, as_dict=True)
    
    return data


def get_conditions(filters):
    """Build SQL conditions based on filters"""
    conditions = ""
    
    if filters.get("employee"):
        conditions += f" AND a.employee = '{filters.get('employee')}'"
    
    if filters.get("from_date"):
        conditions += f" AND a.attendance_date >= '{filters.get('from_date')}'"
    
    if filters.get("to_date"):
        conditions += f" AND a.attendance_date <= '{filters.get('to_date')}'"
    
    if filters.get("department"):
        conditions += f" AND e.department = '{filters.get('department')}'"
    
    if filters.get("project"):
        conditions += f" AND a.custom_project = '{filters.get('project')}'"
    
    if filters.get("shift"):
        conditions += f" AND a.shift = '{filters.get('shift')}'"
    
    if filters.get("status"):
        conditions += f" AND a.status = '{filters.get('status')}'"
    
    return conditions