# # Leave Allocation override
# import hrms.hr.doctype.leave_application.leave_application as leave_app_original
# from hrmscustomization.hrms_overrides.leave_application import (
#     get_leave_allocation_records,
# )

# # Leave Encashment override
# from hrms.hr.doctype.leave_encashment.leave_encashment import LeaveEncashment
# from hrmscustomization.hrms_overrides.leave_encashment import (
#     set_leave_balance,
#     get_leave_adjustment_balance,
# )


# def override_leave_allocation():
#     """Override get_leave_allocation_records"""
#     leave_app_original.get_leave_allocation_records = get_leave_allocation_records


# def override_leave_encashment():
#     """Override Leave Encashment controller methods"""
#     LeaveEncashment.set_leave_balance = set_leave_balance
#     LeaveEncashment.get_leave_adjustment_balance = get_leave_adjustment_balance


# def override_all(*args, **kwargs):
#     """Monkey patch HRMS functions safely"""
#     import hrms.hr.doctype.leave_application.leave_application as original
#     from hrmscustomization.hrms_overrides.leave_application import get_leave_allocation_records

#     original.get_leave_allocation_records = get_leave_allocation_records
