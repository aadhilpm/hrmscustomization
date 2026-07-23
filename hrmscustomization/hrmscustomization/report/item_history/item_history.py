import frappe


def execute(filters=None):
    filters = filters or {}

    columns = get_columns()
    data = get_data(filters)

    return columns, data


def get_columns():
    return [
        {
            "label": "Item Code",
            "fieldname": "item_code",
            "fieldtype": "Link",
            "options": "Item",
            "width": 140,
        },
        {
            "label": "Item Name",
            "fieldname": "item_name",
            "fieldtype": "Data",
            "width": 180,
        },
        {
            "label": "Description",
            "fieldname": "description",
            "fieldtype": "Data",
            "width": 250,
        },
        {
            "label": "Item Group",
            "fieldname": "item_group",
            "fieldtype": "Link",
            "options": "Item Group",
            "width": 150,
        },
		{
			"label": "Purchase Order Qty",
			"fieldname": "purchase_order_qty",
			"fieldtype": "Float",
			"precision": 2,
			"width": 140,
		},
        {
            "label": "Purchase Receipt Qty",
            "fieldname": "purchase_receipt_qty",
            "fieldtype": "Float",
            "precision": 2,
            "width": 150,
        },
        {
            "label": "Material Receipt Qty",
            "fieldname": "material_receipt_qty",
            "fieldtype": "Float",
            "precision": 2,
            "width": 150,
        },
        {
            "label": "Material Issue Qty",
            "fieldname": "material_issue_qty",
            "fieldtype": "Float",
            "precision": 2,
            "width": 150,
        },
        {
            "label": "Balance Qty",
            "fieldname": "balance_qty",
            "fieldtype": "Float",
            "precision": 2,
            "width": 130,
        },
        {
            "label": "Balance Rate",
            "fieldname": "valuation_rate",
            "fieldtype": "Currency",
            "width": 120,
        },
        {
            "label": "Balance Amount",
            "fieldname": "balance_amount",
            "fieldtype": "Currency",
            "width": 120,
        }
    ]


def get_conditions(filters):
    conditions = ""

    if filters.get("item"):
        conditions += " AND item.name = %(item)s"

    if filters.get("item_group"):
        conditions += " AND item.item_group = %(item_group)s"

    return conditions


def get_valuation_rates(filters):
    """
    Returns {item_code: valuation_rate} using the valuation_rate
    of the latest (chronologically last) Stock Ledger Entry for
    each item, up to filters.to_date. Same logic Frappe's own
    Stock Balance report uses (last SLE wins).
    """

    conditions = ""
    if filters.get("to_date"):
        conditions += " AND sle.posting_date <= %(to_date)s"

    sle_entries = frappe.db.sql(
        f"""
        SELECT
            sle.item_code,
            sle.valuation_rate
        FROM `tabStock Ledger Entry` sle
        WHERE
            sle.docstatus < 2
            AND sle.is_cancelled = 0
            {conditions}
        ORDER BY sle.posting_datetime ASC, sle.creation ASC
        """,
        filters,
        as_dict=True,
    )

    valuation_map = {}
    for entry in sle_entries:
        # last entry per item_code overwrites earlier ones
        valuation_map[entry.item_code] = entry.valuation_rate

    return valuation_map


def get_balance_qty(filters):
    """
    Returns {item_code: balance_qty} the same way the core Frappe
    Stock Balance report computes bal_qty — by summing actual_qty
    from every Stock Ledger Entry (across all warehouses) up to
    filters.to_date.
    """

    conditions = ""
    if filters.get("to_date"):
        conditions += " AND sle.posting_date <= %(to_date)s"

    sle_entries = frappe.db.sql(
        f"""
        SELECT
            sle.item_code,
            SUM(sle.actual_qty) AS qty
        FROM `tabStock Ledger Entry` sle
        WHERE
            sle.docstatus < 2
            AND sle.is_cancelled = 0
            {conditions}
        GROUP BY sle.item_code
        """,
        filters,
        as_dict=True,
    )

    balance_map = {}
    for entry in sle_entries:
        balance_map[entry.item_code] = entry.qty

    return balance_map


def get_data(filters):

    conditions = get_conditions(filters)

    items = frappe.db.sql(
        f"""
        SELECT
            item.name,
            item.item_name,
            item.description,
            item.item_group
        FROM `tabItem` item
        WHERE item.disabled = 0
        {conditions}
        ORDER BY item.name
        """,
        filters,
        as_dict=True,
    )

    # -----------------------------------------
    # Purchase Order Qty
    # -----------------------------------------

    po_qty = frappe.db.sql(
        """
        SELECT
            poi.item_code,
            SUM(poi.qty) qty
        FROM `tabPurchase Order Item` poi
        INNER JOIN `tabPurchase Order` po
            ON po.name = poi.parent
        WHERE
            po.docstatus = 1
            AND po.transaction_date BETWEEN %(from_date)s AND %(to_date)s
        GROUP BY poi.item_code
        """,
        filters,
        as_dict=True,
    )

    po_map = {d.item_code: d.qty for d in po_qty}

    # -----------------------------------------
    # Purchase Receipt Qty
    # -----------------------------------------

    pr_qty = frappe.db.sql(
        """
        SELECT
            pri.item_code,
            SUM(pri.qty) qty
        FROM `tabPurchase Receipt Item` pri
        INNER JOIN `tabPurchase Receipt` pr
            ON pr.name = pri.parent
        WHERE
            pr.docstatus = 1
            AND pr.posting_date BETWEEN %(from_date)s AND %(to_date)s
        GROUP BY pri.item_code
        """,
        filters,
        as_dict=True,
    )

    pr_map = {d.item_code: d.qty for d in pr_qty}

    # -----------------------------------------
    # Material Receipt
    # -----------------------------------------

    mr_qty = frappe.db.sql(
        """
        SELECT
            sed.item_code,
            SUM(sed.qty) qty
        FROM `tabStock Entry Detail` sed
        INNER JOIN `tabStock Entry` se
            ON se.name = sed.parent
        WHERE
            se.docstatus = 1
            AND se.stock_entry_type='Material Receipt'
            AND se.posting_date BETWEEN %(from_date)s AND %(to_date)s
        GROUP BY sed.item_code
        """,
        filters,
        as_dict=True,
    )

    mr_map = {d.item_code: d.qty for d in mr_qty}

    # -----------------------------------------
    # Material Issue
    # -----------------------------------------

    mi_qty = frappe.db.sql(
        """
        SELECT
            sed.item_code,
            SUM(sed.qty) qty
        FROM `tabStock Entry Detail` sed
        INNER JOIN `tabStock Entry` se
            ON se.name = sed.parent
        WHERE
            se.docstatus = 1
            AND se.stock_entry_type='Material Issue'
            AND se.posting_date BETWEEN %(from_date)s AND %(to_date)s
        GROUP BY sed.item_code
        """,
        filters,
        as_dict=True,
    )

    mi_map = {d.item_code: d.qty for d in mi_qty}

    # -----------------------------------------
    # Valuation Rate (latest SLE rate per item)
    # -----------------------------------------

    valuation_map = get_valuation_rates(filters)

    # -----------------------------------------
    # Balance Qty (same logic as Stock Balance report)
    # -----------------------------------------

    balance_qty_map = get_balance_qty(filters)

    # -----------------------------------------
    # Build Report
    # -----------------------------------------

    data = []

    for item in items:

        po = po_map.get(item.name, 0) or 0
        pr = pr_map.get(item.name, 0) or 0
        mr = mr_map.get(item.name, 0) or 0
        mi = mi_map.get(item.name, 0) or 0

        balance = balance_qty_map.get(item.name, 0) or 0

        valuation_rate = valuation_map.get(item.name, 0) or 0

        data.append(
            {
                "item_code": item.name,
                "item_name": item.item_name,
                "description": item.description,
                "item_group": item.item_group,
                "purchase_order_qty": round(po, 2),
                "purchase_receipt_qty": round(pr, 2),
                "material_receipt_qty": round(mr, 2),
                "material_issue_qty": round(mi, 2),
                "balance_qty": round(balance, 2),
                "valuation_rate": round(valuation_rate, 2),
                "balance_amount": round(balance * valuation_rate, 2),
            }
        )
    total_po_qty = 0
    total_pr_qty = 0
    total_mr_qty = 0
    total_mi_qty = 0
    total_balance_qty = 0
    total_balance_rate = 0
    total_balance_amount = 0

    for row in data:
        total_po_qty += row.get("purchase_order_qty", 0)
        total_pr_qty += row.get("purchase_receipt_qty", 0)
        total_mr_qty += row.get("material_receipt_qty", 0)
        total_mi_qty += row.get("material_issue_qty", 0)
        total_balance_qty += row.get("balance_qty", 0)
        total_balance_rate += row.get("valuation_rate", 0)
        total_balance_amount += row.get("balance_amount", 0)

    data.append(
        {
            "item_code": "Total",
            "purchase_order_qty": round(total_po_qty, 2),
            "purchase_receipt_qty": round(total_pr_qty, 2),
            "material_receipt_qty": round(total_mr_qty, 2),
            "material_issue_qty": round(total_mi_qty, 2),
            "balance_qty": round(total_balance_qty, 2),
            "valuation_rate": round(total_balance_rate, 2),
            "balance_amount": round(total_balance_amount, 2),
            "bold": 1,
        }
    )
    return data