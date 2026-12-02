"""Setup tasks for the MIS Dashboard."""

import json
import os

import frappe


def ensure_mis_dashboard_page():
    """Rename the former page and keep the app-owned MIS Dashboard in sync."""
    old_name = "financial-dashboard"
    name = "mis-dashboard"
    if frappe.db.exists("Page", old_name):
        if frappe.db.exists("Page", name):
            frappe.delete_doc("Page", old_name, ignore_permissions=True, force=True)
        else:
            frappe.rename_doc("Page", old_name, name, force=True)

    path = os.path.join(
        os.path.dirname(__file__),
        "page",
        "mis_dashboard",
        "mis_dashboard.json",
    )
    with open(path, encoding="utf-8") as source:
        values = json.load(source)

    # Page files carry export metadata. Do not copy timestamps back onto a
    # database document: save() uses the loaded modified timestamp to detect
    # concurrent changes and will reject a stale exported value.
    for field in ("name", "doctype", "owner", "creation", "modified", "modified_by", "docstatus"):
        values.pop(field, None)

    if frappe.db.exists("Page", name):
        doc = frappe.get_doc("Page", name)
        changed = False
        for field, value in values.items():
            current = doc.get(field)
            if isinstance(value, list) and isinstance(current, list):
                keys = {key for row in value if isinstance(row, dict) for key in row}
                current = [{key: row.get(key) for key in keys} for row in current]
            if current != value:
                changed = True
                break
        if changed:
            doc.update(values)
            doc.save(ignore_permissions=True)
    else:
        doc = frappe.get_doc({"doctype": "Page", "name": name, **values})
        doc.insert(ignore_permissions=True)
