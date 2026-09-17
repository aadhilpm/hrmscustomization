import frappe
from frappe.utils import flt, cint, getdate, nowdate, add_days, date_diff


@frappe.whitelist()
def get_dashboard_data(filters=None):
    filters = frappe._dict(frappe.parse_json(filters) or {})
    return {
        "kpis": get_kpis(filters),
        "item_group": get_stock_value_by_item_group(filters),
        "warehouse": get_stock_value_by_warehouse(filters),
        "movement": get_stock_movement(filters),
        "ageing": get_stock_ageing(filters),
        "slow_moving": get_slow_moving_stock(filters),
        "stock_detail": get_stock_detail(filters),
    }


def get_bin_conditions(filters, alias="bin"):
    conditions = ["1=1"]
    values = {}
    if filters.get("warehouse"):
        conditions.append(f"{alias}.warehouse = %(warehouse)s")
        values["warehouse"] = filters.warehouse
    if filters.get("item"):
        conditions.append(f"{alias}.item_code = %(item)s")
        values["item"] = filters.item
    if filters.get("item_group") or filters.get("brand"):
        conditions.append(f"{alias}.item_code = item.name")
    if filters.get("item_group"):
        conditions.append("item.item_group = %(item_group)s")
        values["item_group"] = filters.item_group
    if filters.get("brand"):
        conditions.append("item.brand = %(brand)s")
        values["brand"] = filters.brand
    if filters.get("company"):
        conditions.append(f"{alias}.warehouse in (select name from `tabWarehouse` where company = %(company)s)")
        values["company"] = filters.company
    return " and ".join(conditions), values


def needs_item_join(filters):
    return bool(filters.get("item_group") or filters.get("brand"))


def get_kpis(filters):
    cond, values = get_bin_conditions(filters)
    join = ", `tabItem` item" if needs_item_join(filters) else ""
    row = frappe.db.sql(f"""
        select sum(bin.actual_qty) as stock_qty,
            sum(bin.stock_value) as stock_value,
            count(distinct case when bin.actual_qty > 0 then bin.item_code end) as item_count
        from `tabBin` bin {join} where {cond}
    """, values, as_dict=True)[0]
    from_date = filters.get("from_date") or add_days(nowdate(), -30)
    to_date = filters.get("to_date") or nowdate()
    movement = get_movement_totals(filters, from_date, to_date)
    batch_count = frappe.db.count("Batch")
    return {
        "stock_qty": flt(row.stock_qty),
        "stock_value": flt(row.stock_value),
        "incoming": flt(movement.get("incoming")),
        "outgoing": flt(movement.get("outgoing")),
        "items": cint(row.item_count),
        "batches": cint(batch_count),
        "low_stock": cint(get_low_stock_count(filters)),
        "old_stock_value": flt(get_old_stock_value(filters)),
    }


def get_movement_totals(filters, from_date, to_date):
    cond, values = get_sle_conditions(filters)
    values.update({"from_date": from_date, "to_date": to_date})
    row = frappe.db.sql(f"""
        select sum(case when actual_qty > 0 then actual_qty else 0 end) as incoming,
            sum(case when actual_qty < 0 then abs(actual_qty) else 0 end) as outgoing
        from `tabStock Ledger Entry` sle
        where sle.is_cancelled = 0 and sle.posting_date between %(from_date)s and %(to_date)s and {cond}
    """, values, as_dict=True)[0]
    return {"incoming": row.incoming or 0, "outgoing": row.outgoing or 0}


def get_low_stock_count(filters):
    cond, values = get_bin_conditions(filters)
    join = "" if needs_item_join(filters) else ", `tabItem` item"
    bins = frappe.db.sql(f"""
        select bin.item_code, bin.warehouse, bin.actual_qty, item.safety_stock as safety_stock
        from `tabBin` bin {join}
        where {cond} and bin.item_code = item.name
    """, values, as_dict=True)
    if not bins:
        return 0
    item_codes = list({b.item_code for b in bins})
    reorder_rows = frappe.db.sql("""
        select parent as item_code, warehouse, warehouse_reorder_level
        from `tabItem Reorder`
        where parent in %(items)s and warehouse_reorder_level > 0
    """, {"items": item_codes}, as_dict=True)
    reorder_map = {(r.item_code, r.warehouse or None): flt(r.warehouse_reorder_level) for r in reorder_rows}
    count = 0
    for row in bins:
        level = reorder_map.get((row.item_code, row.warehouse))
        if level is None:
            level = reorder_map.get((row.item_code, None))
        if level is None:
            level = flt(row.safety_stock)
        if level and flt(row.actual_qty) <= level:
            count += 1
    return count


def get_old_stock_value(filters, age_days=90):
    cond, values = get_bin_conditions(filters)
    values["cutoff"] = add_days(nowdate(), -age_days)
    join = ", `tabItem` item" if needs_item_join(filters) else ""
    row = frappe.db.sql(f"""
        select sum(bin.stock_value) as value
        from `tabBin` bin {join}
        where {cond} and bin.actual_qty > 0
            and exists (
                select 1 from `tabStock Ledger Entry` sle
                where sle.item_code = bin.item_code and sle.warehouse = bin.warehouse
                    and sle.actual_qty > 0
                group by sle.item_code, sle.warehouse
                having max(sle.posting_date) <= %(cutoff)s
            )
    """, values, as_dict=True)[0]
    return row.value or 0


def group_top_n(rows, n=5):
    if len(rows) <= n:
        return rows
    top = rows[:n]
    rest_total = sum(flt(row.value) for row in rows[n:])
    if rest_total:
        top.append({"label": "Others", "value": rest_total})
    return top


def get_stock_value_by_item_group(filters):
    cond, values = get_bin_conditions(filters)
    rows = frappe.db.sql(f"""
        select item.item_group as label, sum(bin.stock_value) as value
        from `tabBin` bin, `tabItem` item
        where bin.item_code = item.name and {cond}
        group by item.item_group order by value desc
    """, values, as_dict=True)
    return group_top_n(rows)


def get_stock_value_by_warehouse(filters):
    cond, values = get_bin_conditions(filters)
    join = ", `tabItem` item" if needs_item_join(filters) else ""
    rows = frappe.db.sql(f"""
        select bin.warehouse as label, sum(bin.stock_value) as value
        from `tabBin` bin {join} where {cond}
        group by bin.warehouse order by value desc
    """, values, as_dict=True)
    return group_top_n(rows)


def get_sle_conditions(filters):
    conditions = ["1=1"]
    values = {}
    for key, expression in {
        "warehouse": "sle.warehouse = %(warehouse)s",
        "item": "sle.item_code = %(item)s",
        "company": "sle.company = %(company)s",
    }.items():
        if filters.get(key):
            conditions.append(expression)
            values[key] = filters[key]
    if filters.get("item_group"):
        conditions.append("sle.item_code in (select name from `tabItem` where item_group = %(item_group)s)")
        values["item_group"] = filters.item_group
    if filters.get("brand"):
        conditions.append("sle.item_code in (select name from `tabItem` where brand = %(brand)s)")
        values["brand"] = filters.brand
    if filters.get("batch"):
        conditions.append("sle.batch_no = %(batch)s")
        values["batch"] = filters.batch
    return " and ".join(conditions), values


def get_stock_movement(filters):
    from_date = filters.get("from_date") or add_days(nowdate(), -30)
    to_date = filters.get("to_date") or nowdate()
    cond, values = get_sle_conditions(filters)
    values.update({"from_date": from_date, "to_date": to_date})
    return frappe.db.sql(f"""
        select sle.posting_date as date,
            sum(case when sle.actual_qty > 0 then sle.actual_qty else 0 end) as incoming,
            sum(case when sle.actual_qty < 0 then abs(sle.actual_qty) else 0 end) as outgoing
        from `tabStock Ledger Entry` sle
        where sle.is_cancelled = 0 and sle.posting_date between %(from_date)s and %(to_date)s and {cond}
        group by sle.posting_date order by sle.posting_date
    """, values, as_dict=True)


def get_stock_ageing(filters):
    cond, values = get_bin_conditions(filters)
    join = ", `tabItem` item" if needs_item_join(filters) else ""
    rows = frappe.db.sql(f"""
        select bin.item_code, bin.warehouse, bin.stock_value,
            (select max(sle.posting_date) from `tabStock Ledger Entry` sle
             where sle.item_code = bin.item_code and sle.warehouse = bin.warehouse
             and sle.actual_qty > 0) as last_receipt
        from `tabBin` bin {join} where {cond} and bin.actual_qty > 0
    """, values, as_dict=True)
    buckets = {"0-30": 0, "31-60": 0, "61-90": 0, "91-180": 0, ">180": 0}
    today = getdate(nowdate())
    for row in rows:
        age = date_diff(today, getdate(row.last_receipt)) if row.last_receipt else 0
        value = flt(row.stock_value)
        bucket = "0-30" if age <= 30 else "31-60" if age <= 60 else "61-90" if age <= 90 else "91-180" if age <= 180 else ">180"
        buckets[bucket] += value
    return [{"label": key, "value": value} for key, value in buckets.items()]


def get_slow_moving_stock(filters, limit=10):
    cond, values = get_bin_conditions(filters)
    join = ", `tabItem` item" if needs_item_join(filters) else ""
    rows = frappe.db.sql(f"""
        select bin.item_code,
            (select item_name from `tabItem` where name = bin.item_code) as item_name,
            bin.warehouse, bin.actual_qty,
            (select max(sle.posting_date) from `tabStock Ledger Entry` sle
             where sle.item_code = bin.item_code and sle.warehouse = bin.warehouse) as last_movement
        from `tabBin` bin {join} where {cond} and bin.actual_qty > 0
    """, values, as_dict=True)
    today = getdate(nowdate())
    for row in rows:
        row["days"] = date_diff(today, getdate(row.last_movement)) if row.last_movement else 0
    return sorted(rows, key=lambda row: row["days"], reverse=True)[:limit]


def get_stock_detail(filters, limit=200):
    cond, values = get_bin_conditions(filters)
    join = "" if needs_item_join(filters) else ", `tabItem` item"
    values["limit"] = limit
    return frappe.db.sql(f"""
        select bin.item_code as item, item.item_name as name, item.brand as brand,
            bin.warehouse as warehouse, bin.actual_qty as qty,
            bin.valuation_rate as rate, bin.stock_value as value
        from `tabBin` bin {join}
        where {cond} and bin.item_code = item.name
        order by bin.stock_value desc limit %(limit)s
    """, values, as_dict=True)


@frappe.whitelist()
def get_items_in_warehouse(doctype, txt, searchfield, start, page_len, filters):
    filters = frappe.parse_json(filters) if isinstance(filters, str) else (filters or {})
    warehouse = filters.get("warehouse")
    if not warehouse:
        return []
    values = {"warehouse": warehouse, "txt": f"%{txt}%", "start": cint(start), "page_len": cint(page_len) or 20}
    return frappe.db.sql("""
        select item.name, item.item_name from `tabItem` item
        where item.name in (select bin.item_code from `tabBin` bin where bin.warehouse = %(warehouse)s)
        and (item.name like %(txt)s or item.item_name like %(txt)s)
        order by item.name limit %(page_len)s offset %(start)s
    """, values)


@frappe.whitelist()
def get_item_stock_in_warehouse(item_code, warehouse):
    return frappe.db.get_value("Bin", {"item_code": item_code, "warehouse": warehouse},
        ["actual_qty", "stock_value", "valuation_rate"], as_dict=True) or {
            "actual_qty": 0, "stock_value": 0, "valuation_rate": 0
        }


@frappe.whitelist()
def get_daily_feed_balance(warehouse, item=None):
    conditions = ["bin.warehouse = %(warehouse)s"]
    values = {"warehouse": warehouse}
    if item:
        conditions.append("bin.item_code = %(item)s")
        values["item"] = item
    return frappe.db.sql(f"""
        select bin.item_code as item, item.item_name as item_name,
            item.stock_uom as uom, bin.actual_qty as qty
        from `tabBin` bin, `tabItem` item
        where bin.item_code = item.name and {' and '.join(conditions)}
        order by item.item_name limit 10
    """, values, as_dict=True)
