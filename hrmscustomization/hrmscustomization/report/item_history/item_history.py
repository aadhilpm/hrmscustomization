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
    ]


def get_conditions(filters):
    conditions = ""

    if filters.get("item"):
        conditions += " AND item.name = %(item)s"

    if filters.get("item_group"):
        conditions += " AND item.item_group = %(item_group)s"

    return conditions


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
    # Build Report
    # -----------------------------------------

    data = []

    for item in items:

        po = po_map.get(item.name, 0) or 0
        pr = pr_map.get(item.name, 0) or 0
        mr = mr_map.get(item.name, 0) or 0
        mi = mi_map.get(item.name, 0) or 0

        balance = pr + mr - mi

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
            }
        )

    return data