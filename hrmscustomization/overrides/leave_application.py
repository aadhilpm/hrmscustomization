import frappe
from frappe.utils import flt
from hrms.hr.doctype.leave_application.leave_application import LeaveApplication


class CustomLeaveApplication(LeaveApplication):

    def validate(self):

        # Parent validate
        super().validate()

        # Set forecasted balance
        self.set_forecasted_leave_balance()

    def set_forecasted_leave_balance(self):

        available_balance = flt(self.leave_balance)

        leave_days = flt(self.total_leave_days)

        forecasted_balance = available_balance - leave_days

        self.custom_forecasted_leave_balance = forecasted_balance