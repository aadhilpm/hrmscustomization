import frappe
from frappe import _

def cap_encashment_days(doc, method=None):
    """
    Make sure encashment_days never exceeds actual_encashable_days.
    This prevents frappe.throw from ERPNext core.
    """
    if not doc.encashment_days:
        doc.encashment_days = doc.actual_encashable_days

    if doc.encashment_days > doc.actual_encashable_days:
        doc.encashment_days = doc.actual_encashable_days
        # Optional: show message, remove if you want silent behavior
        frappe.msgprint(
            _("Encashment Days capped at {0} as per Leave Type settings").format(
                doc.actual_encashable_days
            ),
            alert=True
        )
