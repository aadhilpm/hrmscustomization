import frappe

def cache_manual_rates(doc, method):
    """before_validate: core overwrite karne se pehle user ki value save kar lo"""
    if doc.stock_entry_type != "Material Issue":
        return

    doc._manual_basic_rates = {}
    for item in doc.items:
        if item.s_warehouse and not item.t_warehouse:
            doc._manual_basic_rates[item.name] = item.basic_rate


def enforce_manual_rate(doc, method):
    """validate: core ke overwrite karne ke baad user ki value wapas force set karo"""
    if doc.stock_entry_type != "Material Issue":
        return

    manual_rates = getattr(doc, "_manual_basic_rates", {})
    for item in doc.items:
        if item.name in manual_rates:
            item.basic_rate = manual_rates[item.name]