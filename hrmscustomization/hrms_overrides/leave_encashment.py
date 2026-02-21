import frappe
from frappe import _, bold
from frappe.utils import flt
from hrms.hr.doctype.leave_encashment.leave_encashment import LeaveEncashment
from hrms.hr.doctype.leave_application.leave_application import get_leaves_for_period


class LeaveEncashmentOverride(LeaveEncashment):

    # -----------------------------
    # Validate Encashment Days
    # -----------------------------
    def set_encashment_days(self):

        # Set default if not provided
        if not self.encashment_days:
            self.encashment_days = self.actual_encashable_days

        encashment_days = flt(self.encashment_days)
        actual_days = flt(self.actual_encashable_days)
        forecasted_days = flt(self.custom_forecasted_encashable_days)

        # Case 1: Employee going on vacation or leaving company
        if self.custom_is_employee_going_on_vacation or self.custom_employee_leaving_company:
            if encashment_days > forecasted_days:
                frappe.throw(
                    _("Encashment Days cannot exceed {0} ({1})").format(
                        bold(_("Forecasted Encashable Days")),
                        forecasted_days,
                    )
                )

        # Case 2: Normal encashment
        else:
            if encashment_days > actual_days:
                frappe.throw(
                    _("Encashment Days cannot exceed {0} ({1})").format(
                        bold(_("Actual Encashable Days")),
                        actual_days,
                    )
                )

    # -----------------------------
    # Calculate Leave Balance
    # -----------------------------
    # def set_leave_balance(self):
    #     allocation = self.get_leave_allocation()

    #     if not allocation:
    #         frappe.throw(
    #             _("No Leaves Allocated to Employee: {0} for Leave Type: {1}").format(
    #                 self.employee, self.leave_type
    #             )
    #         )

    #     # --- HRMS get_leave_details Integration ---
    #     from hrms.hr.doctype.leave_application.leave_application import get_leave_details
        
    #     # Ye function poori list return karta hai
    #     leave_details_all = get_leave_details(self.employee, self.encashment_date)
        
    #     # Ab hum check karenge ke hamara specific leave_type us mein hai ya nahi
    #     leave_info = leave_details_all.get("leave_allocation", {}).get(self.leave_type, {})
        
    #     # Remaining leaves nikalna
    #     remaining_leaves = flt(leave_info.get("remaining_leaves", 0))

    #     # Aapka purana base_leave_balance ka formula
    #     base_leave_balance = (
    #         remaining_leaves
    #         - flt(allocation.carry_forwarded_leaves_count)
    #         + get_leaves_for_period(
    #             self.employee,
    #             self.leave_type,
    #             allocation.from_date,
    #             self.encashment_date,
    #         )
    #     )
    #     # ------------------------

    #     adjustment_balance = self.get_leave_adjustment_balance()

    #     self.leave_balance = base_leave_balance + adjustment_balance
    #     self.leave_allocation = allocation.name

    def set_leave_balance(self):
        allocation = self.get_leave_allocation()

        if not allocation:
            frappe.throw(_("No Leaves Allocated..."))

        from hrms.hr.doctype.leave_application.leave_application import get_leave_details
        
        # 1. Yahan se 77 wali value mil rahi hai
        leave_details_all = get_leave_details(self.employee, self.encashment_date)
        leave_info = leave_details_all.get("leave_allocation", {}).get(self.leave_type, {})
        
        # 2. Ye exact 77.0 hogi
        remaining_leaves = flt(leave_info.get("remaining_leaves", 0))

        # 3. FIX: Agar aapko 77 hi chahiye, toh extra calculation hata dein
        # Agar aap adjustment balance add karna chahte hain toh sirf wo karein
        adjustment_balance = self.get_leave_adjustment_balance()

        # Direct remaining_leaves use karein agar 77 target hai
        self.leave_balance = remaining_leaves + adjustment_balance
        self.leave_allocation = allocation.name

    # -----------------------------
    # Get Leave Adjustment Balance
    # -----------------------------
    def get_leave_adjustment_balance(self):

        adjustments = frappe.get_all(
            "Leave Adjustment",
            filters={
                "employee": self.employee,
                "leave_type": self.leave_type,
                "docstatus": 1,  # Only submitted adjustments
            },
            fields=[
                "adjustment_type",
                "SUM(leaves_to_adjust) as total_leaves",
            ],
            group_by="adjustment_type",
        )

        adjustment_balance = 0.0

        for row in adjustments:
            total = row.total_leaves or 0

            if row.adjustment_type == "Allocate":
                adjustment_balance += total
            elif row.adjustment_type == "Reduce":
                adjustment_balance -= total

        return adjustment_balance
