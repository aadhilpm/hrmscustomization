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

    values.pop("name", None)
    values.pop("doctype", None)
    if frappe.db.exists("Page", name):
        doc = frappe.get_doc("Page", name)
        doc.update(values)
        doc.save(ignore_permissions=True)
    else:
        doc = frappe.get_doc({"doctype": "Page", "name": name, **values})
        doc.insert(ignore_permissions=True)