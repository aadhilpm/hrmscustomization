import frappe
from frappe import _, bold
from frappe.utils import flt
from hrms.hr.doctype.leave_encashment.leave_encashment import LeaveEncashment
from hrms.hr.doctype.leave_application.leave_application import get_leaves_for_period
from frappe.desk.doctype.bulk_update.bulk_update import submit_cancel_or_update_docs

class LeaveEncashmentOverride(LeaveEncashment):

    # -----------------------------
    # Keep manually entered Encashment Days
    # (applies only while "Employee Leaving Company" is enabled)
    # -----------------------------
    def validate(self):
        manual_days = self.get_manual_encashment_days()
        self.flags.manual_encashment_days = manual_days

        # Put the manual value back before any recalculation starts
        if manual_days:
            self.encashment_days = manual_days

        super().validate()

        # Final check after the standard validation has finished
        self.restore_manual_encashment_days()

    def get_manual_encashment_days(self):
        if not self.custom_employee_leaving_company:
            return None

        days = flt(self.encashment_days)

        # On submit, always use the value that was saved in the database,
        # so nothing sent by the client or changed by an earlier hook can replace it
        if self.docstatus == 1 and self.name:
            saved_days = flt(
                frappe.db.get_value(self.doctype, self.name, "encashment_days")
            )
            if saved_days > 0:
                days = saved_days

        return days if days > 0 else None

    def restore_manual_encashment_days(self):
        manual_days = self.flags.manual_encashment_days

        if not manual_days or not self.custom_employee_leaving_company:
            return

        if flt(self.encashment_days) != flt(manual_days):
            self.encashment_days = manual_days
            # Keep the amount consistent with the restored days
            self.set_encashment_amount()

    @frappe.whitelist()
    def get_leave_details_for_encashment(self):
        # Keep a manually entered value while refreshing balances during validate,
        # including the validation that runs as part of submit.
        manual_encashment_days = self.encashment_days
        self.set_leave_balance()
        self.set_actual_encashable_days()
        self.encashment_days = manual_encashment_days
        self.set_encashment_days()
        self.set_encashment_amount()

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

        # Jab vacation ya leaving enable ho
        if self.custom_is_employee_going_on_vacation or self.custom_employee_leaving_company:
            if encashment_days > forecasted_days:
                frappe.throw(
                    _("Encashment Days cannot exceed {0} ({1})").format(
                        bold(_("Forecasted Encashable Days")),
                        forecasted_days,
                    )
                )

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

        leave_details_all = get_leave_details(self.employee, self.encashment_date)
        leave_info = leave_details_all.get("leave_allocation", {}).get(self.leave_type, {})

        remaining_leaves = flt(leave_info.get("remaining_leaves", 0))

        self.leave_balance = remaining_leaves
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


    def before_submit(self):
        # Make sure the manual Encashment Days is still intact before submitting
        self.restore_manual_encashment_days()

        if self.custom_is_employee_going_on_vacation == 1:
            current_date = frappe.utils.getdate(self.custom_vacation_from)
            end_date = frappe.utils.getdate(self.custom_vacation_end)
            while current_date <= end_date:
                attendance = frappe.new_doc("Attendance")
                attendance.employee = self.employee
                attendance.attendance_date = current_date
                attendance.status = "On Leave"
                attendance.flags.ignore_mandatory = True
                attendance.insert()
                attendance.submit()
                current_date = frappe.utils.add_days(current_date,1)
    def before_cancel(self):
        filters = [
            ['employee', '=', self.employee],
            ['status', '=', 'On Leave'],
            ['attendance_date', 'between', (frappe.utils.getdate(self.custom_vacation_from), frappe.utils.getdate(self.custom_vacation_end))]
        ]
        all_attendance = frappe.db.get_list('Attendance', filters = filters, fields = ["name"], pluck = "name")
        submit_cancel_or_update_docs('Attendance', all_attendance, action="cancel", data=None, task_id=None)
        super().before_cancel()

    def set_encashment_amount(self):
        salary_assignment_list = frappe.get_all(
            "Salary Structure Assignment",
            filters={"employee": self.employee, "from_date": ("<=", self.encashment_date)},
            order_by="from_date desc",
            limit_page_length=1
        )
        if not salary_assignment_list:
            frappe.throw(_("No Salary Structure Assignment found for Employee {0}").format(self.employee))
        salary_assignment = frappe.get_doc("Salary Structure Assignment", salary_assignment_list[0].name)
        custom_formula = frappe.db.get_value(
            "Salary Structure", salary_assignment.salary_structure, "custom_leave_salary_formula"
        )
        
        if custom_formula:
            context = salary_assignment.as_dict()
            try:
                per_day_encashment = flt(frappe.safe_eval(custom_formula, None, context))
            except Exception as e:
                frappe.throw(_("Error in evaluating leave salary formula: {0}").format(e))
        else:
            per_day_encashment = frappe.db.get_value(
                "Salary Structure", salary_assignment.salary_structure, "leave_encashment_amount_per_day"
            )
            if not per_day_encashment:
                per_day_encashment = 0
        self.encashment_amount = self.encashment_days * per_day_encashment