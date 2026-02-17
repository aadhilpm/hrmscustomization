# import frappe
# from frappe import _
# from hrms.hr.doctype.leave_encashment.leave_encashment import (
# 	get_leaves_for_period,
# )


# def set_leave_balance(self):
# 	"""Custom Leave Balance Calculation with Leave Adjustment"""

# 	allocation = self.get_leave_allocation()

# 	if not allocation:
# 		frappe.throw(
# 			_("No Leaves Allocated to Employee: {0} for Leave Type: {1}").format(
# 				self.employee, self.leave_type
# 			)
# 		)

# 	# Base leave balance
# 	base_leave_balance = (
# 		allocation.total_leaves_allocated
# 		- allocation.carry_forwarded_leaves_count
# 		+ get_leaves_for_period(
# 			self.employee,
# 			self.leave_type,
# 			allocation.from_date,
# 			self.encashment_date,
# 		)
# 	)

# 	# Custom adjustment balance
# 	adjustment_balance = get_leave_adjustment_balance(self)

# 	self.leave_balance = base_leave_balance + adjustment_balance
# 	self.leave_allocation = allocation.name


# def get_leave_adjustment_balance(self):
# 	"""Get Leave Adjustment (Allocate / Reduce)"""

# 	adjustments = frappe.get_all(
# 		"Leave Adjustment",
# 		filters={
# 			"employee": self.employee,
# 			"leave_type": self.leave_type,
# 			"docstatus": 1,
# 		},
# 		fields=[
# 			"adjustment_type",
# 			"sum(leaves_to_adjust) as total_leaves",
# 		],
# 		group_by="adjustment_type",
# 	)

# 	adjustment_balance = 0.0

# 	for row in adjustments:
# 		if row.adjustment_type == "Allocate":
# 			adjustment_balance += row.total_leaves or 0
# 		elif row.adjustment_type == "Reduce":
# 			adjustment_balance -= row.total_leaves or 0

# 	return adjustment_balance
