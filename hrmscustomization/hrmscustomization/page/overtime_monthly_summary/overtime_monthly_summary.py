import frappe
from frappe import _
from frappe.utils import getdate, get_first_day, get_last_day, add_months, today
from datetime import datetime
import calendar

@frappe.whitelist()
def get_monthly_overtime_summary(month=None, year=None, department=None):
    """Get monthly overtime summary in calendar format"""
    
    # Default to current month if not provided
    if not month or not year:
        current_date = getdate(today())
        month = month or current_date.month
        year = year or current_date.year
    
    # Convert to integers
    month = int(month)
    year = int(year)
    
    # Get date range for the month
    start_date = get_first_day(f"{year}-{month:02d}-01")
    end_date = get_last_day(start_date)
    
    # Get number of days in month
    days_in_month = (end_date - start_date).days + 1
    
    # Base conditions for employees
    conditions = ["e.custom_overtime_eligible = 1", "e.status = 'Active'"]
    values = {}
    
    if department:
        conditions.append("e.department = %(department)s")
        values["department"] = department
    
    # Get eligible employees
    employee_query = f"""
        SELECT DISTINCT e.name as employee, e.employee_name, e.department
        FROM `tabEmployee` e
        WHERE {" AND ".join(conditions)}
        ORDER BY e.department, e.employee_name
    """
    
    employees = frappe.db.sql(employee_query, values, as_dict=True)
    
    if not employees:
        return {
            "employees": [],
            "calendar_data": {},
            "month": calendar.month_name[int(month)],
            "year": int(year),
            "days_in_month": days_in_month,
            "summary_stats": {}
        }
    
    # Get all attendance data for the month
    employee_ids = [emp.employee for emp in employees]
    placeholders = ','.join(['%s'] * len(employee_ids))
    
    attendance_query = f"""
        SELECT 
            a.employee,
            a.attendance_date,
            a.status,
            a.working_hours,
            a.custom_calculated_ot_hours,
            a.custom_normal_ot,
            a.custom_holiday_ot,
            a.custom_special_ot,
            a.custom_ot_approved,
            a.custom_ot_approval_request,
            a.name as attendance_id,
            DAY(a.attendance_date) as day_of_month
        FROM `tabAttendance` a
        WHERE a.employee IN ({placeholders})
          AND a.attendance_date BETWEEN %s AND %s
          AND a.docstatus = 1
          AND (
              a.custom_calculated_ot_hours > 0 OR
              a.custom_normal_ot > 0 OR
              a.custom_holiday_ot > 0 OR
              a.custom_special_ot > 0
          )
        ORDER BY a.employee, a.attendance_date
    """
    
    query_params = employee_ids + [start_date, end_date]
    attendance_data = frappe.db.sql(attendance_query, query_params, as_dict=True)
    
    # Organize data by employee and day
    calendar_data = {}
    for emp in employees:
        calendar_data[emp.employee] = {
            "employee_name": emp.employee_name,
            "department": emp.department,
            "days": {}
        }
    
    # Fill in the attendance/overtime data
    total_calculated = 0
    total_approved = 0
    total_pending = 0
    
    for record in attendance_data:
        emp_id = record.employee
        day = record.day_of_month
        
        calculated_ot = record.custom_calculated_ot_hours or 0
        approved_ot = (record.custom_normal_ot or 0) + (record.custom_holiday_ot or 0) + (record.custom_special_ot or 0)
        
        calendar_data[emp_id]["days"][day] = {
            "attendance_date": record.attendance_date,
            "attendance_status": record.status,
            "working_hours": record.working_hours or 0,
            "calculated_ot": calculated_ot,
            "approved_ot": approved_ot,
            "normal_ot": record.custom_normal_ot or 0,
            "holiday_ot": record.custom_holiday_ot or 0,
            "special_ot": record.custom_special_ot or 0,
            "is_approved": record.custom_ot_approved or 0,
            "approval_request": record.custom_ot_approval_request,
            "attendance_id": record.attendance_id,
            "has_overtime": calculated_ot > 0 or approved_ot > 0
        }
        
        total_calculated += calculated_ot
        if record.custom_ot_approved:
            total_approved += approved_ot
        else:
            total_pending += approved_ot
    
    summary_stats = {
        "total_employees": len(employees),
        "total_calculated_ot": round(total_calculated, 2),
        "total_approved_ot": round(total_approved, 2),
        "total_pending_ot": round(total_pending, 2)
    }
    
    return {
        "employees": employees,
        "calendar_data": calendar_data,
        "month": calendar.month_name[int(month)],
        "year": int(year),
        "days_in_month": days_in_month,
        "start_date": start_date,
        "end_date": end_date,
        "summary_stats": summary_stats
    }

@frappe.whitelist()
def get_summary_statistics(start_date, end_date, department=None):
    """Get overall summary statistics"""
    
    conditions = [
        "a.docstatus = 1",
        "a.attendance_date BETWEEN %(start_date)s AND %(end_date)s",
        "e.custom_overtime_eligible = 1"
    ]
    
    values = {
        "start_date": start_date,
        "end_date": end_date
    }
    
    if department:
        conditions.append("e.department = %(department)s")
        values["department"] = department
    
    stats_query = f"""
        SELECT 
            COUNT(DISTINCT a.employee) as total_employees,
            ROUND(COALESCE(SUM(a.custom_normal_ot + a.custom_holiday_ot + a.custom_special_ot), 0), 2) as total_ot_hours,
            COUNT(DISTINCT CASE WHEN (a.custom_normal_ot > 0 OR a.custom_holiday_ot > 0 OR a.custom_special_ot > 0) 
                               AND a.custom_ot_approved = 0 THEN a.name END) as total_pending_records,
            COUNT(DISTINCT CASE WHEN (a.custom_normal_ot > 0 OR a.custom_holiday_ot > 0 OR a.custom_special_ot > 0) 
                               AND a.custom_ot_approved = 1 THEN a.name END) as total_approved_records,
            COUNT(DISTINCT e.department) as departments_with_ot
        FROM `tabAttendance` a
        INNER JOIN `tabEmployee` e ON a.employee = e.name
        WHERE {" AND ".join(conditions)}
          AND (a.custom_normal_ot > 0 OR a.custom_holiday_ot > 0 OR a.custom_special_ot > 0)
    """
    
    stats = frappe.db.sql(stats_query, values, as_dict=True)
    return stats[0] if stats else {}

@frappe.whitelist()
def get_employee_overtime_details(employee, month, year):
    """Get detailed overtime records for a specific employee"""
    
    # Convert to integers
    month = int(month)
    year = int(year)
    
    start_date = get_first_day(f"{year}-{month:02d}-01")
    end_date = get_last_day(start_date)
    
    query = """
        SELECT 
            a.attendance_date,
            a.status,
            a.working_hours,
            a.custom_normal_ot,
            a.custom_holiday_ot,
            a.custom_special_ot,
            a.custom_calculated_ot_hours,
            (a.custom_normal_ot + a.custom_holiday_ot + a.custom_special_ot) as total_ot,
            a.custom_ot_approved,
            a.custom_ot_approval_request,
            a.name as attendance_id,
            CASE 
                WHEN a.custom_ot_approved = 1 THEN 'Approved'
                WHEN (a.custom_normal_ot > 0 OR a.custom_holiday_ot > 0 OR a.custom_special_ot > 0) THEN 'Pending Approval'
                WHEN a.custom_calculated_ot_hours > 0 THEN 'Calculated (Need Request)'
                ELSE 'No OT'
            END as ot_status
        FROM `tabAttendance` a
        WHERE a.employee = %(employee)s
          AND a.attendance_date BETWEEN %(start_date)s AND %(end_date)s
          AND a.docstatus = 1
          AND (
              a.custom_normal_ot > 0 OR 
              a.custom_holiday_ot > 0 OR 
              a.custom_special_ot > 0 OR 
              a.custom_calculated_ot_hours > 0
          )
        ORDER BY a.attendance_date DESC
    """
    
    return frappe.db.sql(query, {
        "employee": employee,
        "start_date": start_date,
        "end_date": end_date
    }, as_dict=True)

@frappe.whitelist()
def create_approval_request_for_month(month, year, department=None, employees=None, comments=""):
    """Create a proper Overtime Approval Request following the existing workflow"""
    
    if isinstance(employees, str):
        import json
        employees = json.loads(employees) if employees else []
    
    # Convert to integers
    month = int(month)
    year = int(year)
    
    # Get date range for the month
    start_date = get_first_day(f"{year}-{month:02d}-01")
    end_date = get_last_day(start_date)
    
    # Create an Overtime Approval Request using the existing workflow
    approval_request = frappe.new_doc("Overtime Approval Request")
    approval_request.request_date = today()
    approval_request.from_date = start_date
    approval_request.to_date = end_date
    approval_request.status = "Approved"  # Set as approved since manager is approving from summary
    approval_request.approver = frappe.session.user
    approval_request.approval_date = today()
    approval_request.comments = comments or f"Monthly approval request for {calendar.month_name[month]} {year} created and approved from OT Summary"
    
    if department:
        approval_request.department = department
    
    # Add specific employee filter if provided
    if employees and len(employees) == 1:
        approval_request.employee = employees[0]
    
    # Save the request first
    approval_request.insert()
    
    # Use the existing fetch_overtime_records method to populate data
    approval_request.fetch_overtime_records()
    
    # Filter for specific employees if multiple selected
    if employees and len(employees) > 1:
        filtered_items = []
        for item in approval_request.overtime_details:
            if item.employee in employees:
                filtered_items.append(item)
        
        # Clear and repopulate with filtered items
        approval_request.overtime_details = []
        for item in filtered_items:
            approval_request.append("overtime_details", item)
    
    # Save the updated request
    approval_request.save()
    
    # Submit the request to complete the approval workflow
    if approval_request.overtime_details:
        approval_request.submit()
        # Explicitly set docstatus to 1 to ensure it's submitted
        frappe.db.set_value("Overtime Approval Request", approval_request.name, "docstatus", 1)
        frappe.db.commit()
    else:
        frappe.throw(_("No overtime records found to approve for the selected criteria"))
    
    return {
        "message": _("Overtime Approval Request {0} created and submitted with {1} records").format(
            approval_request.name, len(approval_request.overtime_details)
        ),
        "approval_request": approval_request.name,
        "url": f"/app/overtime-approval-request/{approval_request.name}"
    }

@frappe.whitelist()
def bulk_approve_existing_request(approval_request_name, comments=""):
    """Approve an existing Overtime Approval Request"""
    
    approval_request = frappe.get_doc("Overtime Approval Request", approval_request_name)
    
    if approval_request.docstatus != 0:
        frappe.throw(_("Only draft requests can be approved"))
    
    # Update approval details
    approval_request.status = "Approved"
    approval_request.approver = frappe.session.user
    approval_request.approval_date = today()
    if comments:
        approval_request.comments = comments
    
    # Submit the request (this will trigger the existing approval workflow)
    approval_request.submit()
    
    return {
        "message": _("Successfully approved overtime request {0} with {1} records").format(
            approval_request.name, len(approval_request.overtime_details)
        ),
        "approval_request": approval_request.name
    }

@frappe.whitelist()
def get_existing_approval_requests(month, year, department=None):
    """Get existing approval requests for the month"""
    
    month = int(month)
    year = int(year)
    
    start_date = get_first_day(f"{year}-{month:02d}-01")
    end_date = get_last_day(start_date)
    
    conditions = [
        "((from_date BETWEEN %(start_date)s AND %(end_date)s) OR (to_date BETWEEN %(start_date)s AND %(end_date)s))"
    ]
    
    values = {
        "start_date": start_date,
        "end_date": end_date
    }
    
    if department:
        conditions.append("(department = %(department)s OR department IS NULL)")
        values["department"] = department
    
    query = f"""
        SELECT 
            name,
            status,
            from_date,
            to_date,
            department,
            employee,
            approver,
            approval_date,
            comments,
            (SELECT COUNT(*) FROM `tabOvertime Approval Request Item` WHERE parent = oar.name) as total_records
        FROM `tabOvertime Approval Request` oar
        WHERE {" AND ".join(conditions)}
        ORDER BY creation DESC
    """
    
    return frappe.db.sql(query, values, as_dict=True)

@frappe.whitelist()
def approve_calculated_overtime(attendance_ids, comments=""):
    """Directly approve calculated overtime by creating and auto-submitting an approval request"""
    
    if not attendance_ids:
        frappe.throw(_("No attendance records provided"))
    
    if isinstance(attendance_ids, str):
        import json
        attendance_ids = json.loads(attendance_ids)
    
    # Get attendance records with calculated overtime
    attendance_records = frappe.db.sql("""
        SELECT 
            a.name, a.employee, a.employee_name, a.attendance_date, 
            a.working_hours, a.custom_calculated_ot_hours,
            e.department
        FROM `tabAttendance` a
        INNER JOIN `tabEmployee` e ON a.employee = e.name
        WHERE a.name IN ({})
          AND a.custom_calculated_ot_hours > 0
          AND a.docstatus = 1
    """.format(','.join(['%s'] * len(attendance_ids))), attendance_ids, as_dict=True)
    
    if not attendance_records:
        frappe.throw(_("No valid calculated overtime records found"))
    
    # Create and auto-submit overtime approval request
    approval_request = frappe.new_doc("Overtime Approval Request")
    approval_request.request_date = today()
    approval_request.status = "Approved"
    approval_request.approver = frappe.session.user
    approval_request.approval_date = today()
    approval_request.comments = comments or "Direct approval from Monthly OT Calendar"
    
    # Set date range
    dates = [r.attendance_date for r in attendance_records]
    approval_request.from_date = min(dates)
    approval_request.to_date = max(dates)
    
    # Add overtime details - move calculated to approved
    for record in attendance_records:
        # Calculate overtime breakdown (simplified - could be enhanced)
        calculated_ot = record.custom_calculated_ot_hours or 0
        
        approval_request.append("overtime_details", {
            "employee": record.employee,
            "employee_name": record.employee_name,
            "attendance_date": record.attendance_date,
            "department": record.department,
            "working_hours": record.working_hours,
            "normal_ot_hours": calculated_ot,  # For now, put all calculated OT as normal OT
            "holiday_ot_hours": 0,
            "special_ot_hours": 0,
            "attendance": record.name
        })
    
    # Save and submit to trigger the approval workflow
    approval_request.insert()
    
    # Move calculated OT to approved OT and clear calculated
    for record in attendance_records:
        calculated_ot = record.custom_calculated_ot_hours or 0
        frappe.db.set_value("Attendance", record.name, {
            "custom_normal_ot": calculated_ot,
            "custom_calculated_ot_hours": 0,
            "custom_ot_approved": 1,
            "custom_ot_approval_request": approval_request.name
        }, update_modified=False)
    
    frappe.db.commit()
    
    return {
        "message": _("Successfully approved overtime for {0} attendance records").format(len(attendance_records)),
        "approval_request": approval_request.name
    }

@frappe.whitelist()
def update_overtime_value(attendance_id, new_value, comments=""):
    """Update overtime value for a specific attendance record"""
    
    if not attendance_id or new_value is None:
        frappe.throw(_("Attendance ID and new value are required"))
    
    try:
        new_value = float(new_value)
        if new_value < 0:
            frappe.throw(_("Overtime value cannot be negative"))
    except (ValueError, TypeError):
        frappe.throw(_("Invalid overtime value"))
    
    # Get the attendance record
    attendance = frappe.get_doc("Attendance", attendance_id)
    
    if not attendance:
        frappe.throw(_("Attendance record not found"))
    
    if attendance.custom_ot_approved:
        frappe.throw(_("Cannot modify approved overtime. Please cancel the approval request first."))
    
    # Update the calculated overtime value
    old_value = attendance.custom_calculated_ot_hours or 0
    
    frappe.db.set_value("Attendance", attendance_id, {
        "custom_calculated_ot_hours": new_value
    }, update_modified=False)
    
    # Log the change in Version doctype
    try:
        version_doc = frappe.new_doc("Version")
        version_doc.ref_doctype = "Attendance"
        version_doc.docname = attendance_id
        version_doc.data = frappe.as_json({
            "changed": [
                {
                    "fieldname": "custom_calculated_ot_hours",
                    "old_value": old_value,
                    "new_value": new_value
                }
            ],
            "comment": f"Overtime value updated via Monthly OT Summary. {comments}".strip()
        })
        version_doc.insert(ignore_permissions=True)
    except Exception as e:
        # If version logging fails, don't break the main function
        frappe.log_error(f"Failed to log overtime change: {str(e)}", "Overtime Update Log")
    
    frappe.db.commit()
    
    return {
        "message": _("Overtime updated from {0} to {1} hours for {2}").format(
            old_value, new_value, attendance.employee_name
        ),
        "old_value": old_value,
        "new_value": new_value
    }

@frappe.whitelist() 
def get_attendance_details(attendance_id):
    """Get detailed information for an attendance record"""
    
    attendance_data = frappe.db.sql("""
        SELECT 
            a.name,
            a.employee,
            a.employee_name,
            a.attendance_date,
            a.status,
            a.working_hours,
            a.custom_calculated_ot_hours,
            a.custom_normal_ot,
            a.custom_holiday_ot,
            a.custom_special_ot,
            a.custom_ot_approved,
            a.custom_ot_approval_request,
            e.department
        FROM `tabAttendance` a
        INNER JOIN `tabEmployee` e ON a.employee = e.name
        WHERE a.name = %s
    """, (attendance_id,), as_dict=True)
    
    if not attendance_data:
        frappe.throw(_("Attendance record not found"))
    
    return attendance_data[0]

@frappe.whitelist()
def get_departments():
    """Get list of departments with overtime eligible employees"""
    departments = frappe.db.sql("""
        SELECT DISTINCT e.department
        FROM `tabEmployee` e
        WHERE e.custom_overtime_eligible = 1
          AND e.status = 'Active'
          AND e.department IS NOT NULL
        ORDER BY e.department
    """, as_dict=True)
    
    return [d.department for d in departments if d.department]