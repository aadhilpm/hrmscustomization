import frappe
from frappe import _

def fetch_overtime_details(doc, method):
    if doc.start_date and doc.end_date:
        # Fetch data only from submitted Bulk Overtime Details
        bulk_overtime_records = frappe.db.sql(
            """
            SELECT 
                bod.employee, 
                bod.total_normal_ot, 
                bod.total_holiday_ot, 
                bod.total_special_ot
            FROM `tabBulk Overtime Details` bod
            JOIN `tabBulk Overtime` bo ON bod.parent = bo.name
            WHERE bo.payroll_date BETWEEN %s AND %s 
              AND bod.employee = %s
              AND bo.docstatus = 1
            """,
            (doc.start_date, doc.end_date, doc.employee),
            as_dict=True
        )

        # Initialize totals
        total_normal_ot = 0
        total_holiday_ot = 0
        total_special_ot = 0

        # Aggregate the overtime values
        for record in bulk_overtime_records:
            total_normal_ot += record.get("total_normal_ot", 0)
            total_holiday_ot += record.get("total_holiday_ot", 0)
            total_special_ot += record.get("total_special_ot", 0)

        # Set the aggregated values in Salary Slip
        doc.custom_total_normal_ot = total_normal_ot
        doc.custom_total_holiday_ot = total_holiday_ot
        doc.custom_total_special_ot = total_special_ot