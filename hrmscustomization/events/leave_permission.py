import frappe

# Roles that can see every Leave Application (HR + workflow approvers above division level)
FULL_ACCESS_ROLES = {
    "System Manager",
    "HR Manager",
    "HR User",
    "HR Leave Review",
    "Manager Operations",
    "COO",
}


def has_full_access(user):
    return user == "Administrator" or bool(FULL_ACCESS_ROLES & set(frappe.get_roles(user)))


def get_allowed_employees(user):
    """Own employee + employees whose Reports To or Div Head is him."""
    own = frappe.get_all("Employee", filters={"user_id": user}, pluck="name")
    if not own:
        return []

    allowed = set(own)
    # Reporting Manager: Employee.reports_to
    allowed.update(frappe.get_all("Employee", filters={"reports_to": ("in", own)}, pluck="name"))
    # Division Manager: Employee.custom_div_head
    allowed.update(frappe.get_all("Employee", filters={"custom_div_head": ("in", own)}, pluck="name"))

    return list(allowed)


def get_permission_query_conditions(user=None):
    user = user or frappe.session.user
    if has_full_access(user):
        return ""

    escaped_user = frappe.db.escape(user)
    conditions = [
        f"`tabLeave Application`.owner = {escaped_user}",
        f"`tabLeave Application`.leave_approver = {escaped_user}",
        f"`tabLeave Application`._assign like {frappe.db.escape('%' + user + '%')}",
    ]

    employees = get_allowed_employees(user)
    if employees:
        conditions.append(
            "`tabLeave Application`.employee in ({})".format(", ".join(frappe.db.escape(e) for e in employees))
        )

    return "({})".format(" or ".join(conditions))


def has_permission(doc, ptype=None, user=None):
    user = user or frappe.session.user
    if has_full_access(user):
        return True

    # owner is always the session user on a new doc, so creation is checked on employee only
    if ptype == "create" or doc.is_new():
        return doc.employee in get_allowed_employees(user)

    if user in (doc.owner, doc.leave_approver) or user in (frappe.parse_json(doc.get("_assign")) or []):
        return True

    return doc.employee in get_allowed_employees(user)
