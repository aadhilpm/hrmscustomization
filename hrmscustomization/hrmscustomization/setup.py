"""Setup tasks for the MIS dashboard."""

import json
import os

import frappe


def ensure_financial_dashboard_page():
    """Create or update the app-owned MIS Dashboard Page."""
    path = os.path.join(
        os.path.dirname(__file__),
        "page",
        "financial_dashboard",
        "financial_dashboard.json",
    )
    with open(path, encoding="utf-8") as source:
        values = json.load(source)

    name = values.pop("name")
    values.pop("doctype", None)
    if frappe.db.exists("Page", name):
        doc = frappe.get_doc("Page", name)
        doc.update(values)
        doc.save(ignore_permissions=True)
    else:
        doc = frappe.get_doc({"doctype": "Page", "name": name, **values})
        doc.insert(ignore_permissions=True)
