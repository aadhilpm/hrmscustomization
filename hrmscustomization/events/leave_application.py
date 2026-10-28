import re
import frappe
from frappe import _
from frappe.utils import flt

@frappe.whitelist()
def get_employee_annual_leave(employee, current_doc=None):
    if not employee:
        frappe.throw(_("Employee is required"))

    # 1. Total Allocated (Jitne bhi positive leaves hain ledger mein)
    total_allocated = frappe.db.sql("""
        SELECT COALESCE(SUM(leaves), 0)
        FROM `tabLeave Ledger Entry`
        WHERE docstatus = 1
          AND leave_type = 'Leave for Encashment (Days)'
          AND employee = %s
          AND leaves > 0
    """, (employee,))[0][0] or 0.0

    # 2. Total Deducted (Jitne bhi negative leaves hain - Encashment, Adjustment, etc.)
    total_deducted = frappe.db.sql("""
        SELECT COALESCE(SUM(leaves), 0)
        FROM `tabLeave Ledger Entry`
        WHERE docstatus = 1
          AND leave_type = 'Leave for Encashment (Days)'
          AND employee = %s
          AND leaves < 0
    """, (employee,))[0][0] or 0.0

    leaves_taken = abs(total_deducted)
    closing_balance = total_allocated + total_deducted # Negative add hoga to minus ho jayega

    leave_balances = [{
        "leave_type": "Annual Leave (Un Paid)",
        "new_allocated": total_allocated,
        "leaves_taken": leaves_taken,
        "leave_expired": 0.0,
        "closing_balance": closing_balance,
        "leave_without_pay": 0.0,
        "extended_leave": 0.0
    }]

    return leave_balances


def validate_airfare(doc, method=None):
    # Airfare can be either Company or Personal, not both
    if doc.get("custom_airfare_company") and doc.get("custom_airfare_personal"):
        frappe.throw(_("Please select only one Airfare option: Company or Personal"))



@frappe.whitelist()
def custom_get_leave_details(employee, date):
    from hrms.hr.doctype.leave_application.leave_application import get_leave_details as standard_get_leave_details
    
    # 1. Standard HRMS ka data lein (jo 16 de raha hai)
    data = standard_get_leave_details(employee, date)
    
    # 2. Apna naya sahi function call karein (jo 10 dega)
    custom_balance_data = get_employee_annual_leave(employee)
    
    target_leave = 'Leave for Encashment (Days)'
    
    # 3. Standard data ko apne data se replace karein
    if data and "leave_allocation" in data and custom_balance_data:
        if target_leave in data["leave_allocation"]:
            used = custom_balance_data[0].get("leaves_taken", 0)
            avail = custom_balance_data[0].get("closing_balance", 0)
            total = custom_balance_data[0].get("new_allocated", 0)
            
            # Keys exactly waisi hi hain jo aapke console mein aayi thin
            data["leave_allocation"][target_leave]["total_leaves"] = total
            data["leave_allocation"][target_leave]["leaves_taken"] = used
            data["leave_allocation"][target_leave]["remaining_leaves"] = avail

    return data