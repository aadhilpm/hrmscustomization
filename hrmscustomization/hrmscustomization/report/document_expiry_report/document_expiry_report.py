# Copyright (c) 2025
# Custom Expiry Report for Employees

import frappe
from frappe.utils import getdate, today

def execute(filters=None):
    columns = get_columns()
    data = get_data(filters)
    return columns, data


def get_columns():
    return [
        {"label": "Employee ID", "fieldname": "employee", "fieldtype": "Link", "options": "Employee", "width": 120},
        {"label": "Employee Name", "fieldname": "employee_name", "fieldtype": "Data", "width": 180},
        {"label": "Document Name", "fieldname": "document_name", "fieldtype": "Data", "width": 150},
        {"label": "Document Number", "fieldname": "document_number", "fieldtype": "Data", "width": 150},
        {"label": "Expiry Date", "fieldname": "expiry_date", "fieldtype": "Date", "width": 120},
        {"label": "Status", "fieldname": "status", "fieldtype": "Data", "width": 120},
    ]


def get_data(filters):
    conditions = ""
    if filters.get("employee"):
        conditions += f" and emp.name = '{filters.get('employee')}' "
    
    employees = frappe.db.sql("""
        SELECT
            emp.name as employee,
            emp.employee_name,
            emp.passport_number,
            emp.valid_upto,
            emp.custom_qatar_id,
            emp.custom_qid_expiry,
            emp.custom_license_expiry,
            emp.custom_health_card_expiry,
            emp.custom_insurance_expiry
        FROM
            `tabEmployee` emp
        WHERE
            emp.docstatus < 2 {conditions}
    """.format(conditions=conditions), as_dict=1)

    data = []
    from_date = getdate(filters.get("from_date")) if filters.get("from_date") else None
    to_date = getdate(filters.get("to_date")) if filters.get("to_date") else None

    # Mapping custom expiry fields to Document Names
    expiry_fields = {
        "Passport": ("passport_number", "valid_upto"),
        "QID": ("custom_qatar_id", "custom_qid_expiry"),
        "License": (None, "custom_license_expiry"),
        "Health Card": (None, "custom_health_card_expiry"),
        "Insurance": (None, "custom_insurance_expiry"),
    }

    for emp in employees:
        for doc_name, (number_field, date_field) in expiry_fields.items():
            expiry_date = emp.get(date_field)
            if not expiry_date:
                continue

            expiry_date = getdate(expiry_date)
            
            # Filter by date range
            if from_date and expiry_date < from_date:
                continue
            if to_date and expiry_date > to_date:
                continue

            # Status check
            status = "Expired" if expiry_date < getdate(today()) else "Going to Expire"

            data.append({
                "employee": emp.employee,
                "employee_name": emp.employee_name,
                "document_name": doc_name,
                "document_number": emp.get(number_field) if number_field else "",
                "expiry_date": expiry_date,
                "status": status
            })

    return data
