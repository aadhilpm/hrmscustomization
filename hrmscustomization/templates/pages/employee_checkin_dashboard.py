import frappe
from frappe import _


def get_context(context):
    """Get context for employee checkin dashboard page"""
    
    context.title = _("Employee Check-in Dashboard")
    context.show_sidebar = False
    
    # Check permissions
    if not frappe.has_permission("Attendance", "read"):
        frappe.throw(_("You don't have permission to access this page"), frappe.PermissionError)
    
    # Add any additional context data if needed
    context.today = frappe.utils.today()
    context.thirty_days_ago = frappe.utils.add_days(frappe.utils.today(), -30)
    
    return context