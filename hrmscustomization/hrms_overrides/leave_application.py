# from frappe.query_builder.functions import Sum, Min, Max
# from frappe.utils import flt
# import frappe

# def get_leave_allocation_records(employee, date, leave_type=None):
#     """
#     Returns total allocated leaves and carry-forward leaves for an employee
#     up to the given date, including deductions as negative leaves.
#     """

#     # DocTypes
#     Ledger = frappe.qb.DocType("Leave Ledger Entry")
#     LeaveAllocation = frappe.qb.DocType("Leave Allocation")
#     LeaveAdjustment = frappe.qb.DocType("Leave Adjustment")

#     # Case for carry-forward leaves
#     cf_leave_case = (
#         frappe.qb.terms.Case()
#         .when(Ledger.is_carry_forward == "1", Ledger.leaves)
#         .else_(0)
#     )

#     # Case for newly allocated leaves
#     new_leaves_case = (
#         frappe.qb.terms.Case()
#         .when(Ledger.is_carry_forward == "0", Ledger.leaves)
#         .else_(0)
#     )

#     # Case for deductions (negative leaves)
#     deduction_case = (
#         frappe.qb.terms.Case()
#         .when(Ledger.is_lwp == 1, -Ledger.leaves)
#         .else_(0)
#     )

#     # Total leaves
#     total_leaves_case = cf_leave_case + new_leaves_case + deduction_case
#     sum_total_leaves = Sum(total_leaves_case).as_("total_leaves")

#     # Query
#     query = (
#         frappe.qb.from_(Ledger)
#         .left_join(LeaveAllocation).on(Ledger.transaction_name == LeaveAllocation.name)
#         .left_join(LeaveAdjustment).on(Ledger.transaction_name == LeaveAdjustment.name)
#         .select(
#             sum_total_leaves,
#             Sum(cf_leave_case).as_("cf_leaves"),
#             Sum(new_leaves_case).as_("new_leaves"),
#             Min(Ledger.from_date).as_("from_date"),
#             Max(Ledger.to_date).as_("to_date"),
#             Ledger.leave_type,
#             Ledger.employee,
#         )
#         .where(
#             (Ledger.employee == employee)
#             & (Ledger.docstatus == 1)
#             & (
#                 (Ledger.transaction_type == "Leave Allocation")
#                 | (Ledger.transaction_type == "Leave Adjustment")
#             )
#             & (Ledger.is_expired == 0)
#             & (
#                 # Newly allocated leaves: valid for the filter date
#                 ((Ledger.is_carry_forward == 0) & (Ledger.to_date >= date))
#                 |
#                 # Carry-forward leaves: valid if their to_date >= from_date and date <= to_date
#                 ((Ledger.is_carry_forward == 1) & (Ledger.to_date >= Ledger.from_date) & (Ledger.to_date >= date))
#             )
#         )
#     )

#     # Optional leave type filter
#     if leave_type:
#         query = query.where(Ledger.leave_type == leave_type)

#     # Group by employee and leave type
#     query = query.groupby(Ledger.employee, Ledger.leave_type)

#     # Execute
#     allocation_details = query.run(as_dict=True)

#     # Format results
#     allocated_leaves = frappe._dict()
#     for d in allocation_details:
#         allocated_leaves.setdefault(
#             d.leave_type,
#             frappe._dict({
#                 "from_date": d.from_date,
#                 "to_date": d.to_date,
#                 "total_leaves_allocated": flt(d.total_leaves),
#                 "unused_leaves": flt(d.cf_leaves),
#                 "new_leaves_allocated": flt(d.new_leaves),
#                 "leave_type": d.leave_type,
#                 "employee": d.employee,
#             }),
#         )

#     return allocated_leaves
