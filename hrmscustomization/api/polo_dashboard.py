"""Permission-aware data APIs for the POLO procurement dashboard."""

from __future__ import annotations

import csv
import io
import json
from collections import defaultdict

import frappe
from frappe import _
from frappe.utils import cint, flt, getdate, nowdate


ALLOWED_PAGE_LENGTHS = (10, 20, 50, 100)


def _args(**overrides):
	data = frappe._dict(frappe.form_dict)
	if data.get("filters"):
		try:
			data.update(json.loads(data.filters))
		except (TypeError, ValueError):
			frappe.throw(_("Invalid filters"))
	data.update(overrides)
	data.page = max(cint(data.get("page") or 1), 1)
	length = cint(data.get("page_length") or 20)
	data.page_length = length if length in ALLOWED_PAGE_LENGTHS else 20
	data.search = (data.get("search") or "").strip()[:140]
	return data


def _require_read(doctype):
	if not frappe.has_permission(doctype, "read"):
		frappe.throw(_("Not permitted to read {0}").format(doctype), frappe.PermissionError)


def _exists(doctype):
	return bool(frappe.db.exists("DocType", doctype))


def _field(doctype, candidates, options=None):
	meta = frappe.get_meta(doctype)
	for name in candidates:
		df = meta.get_field(name)
		if df and (not options or df.options == options):
			return name
	return None


def _permitted_names(doctype, filters=None, search=None, search_fields=None):
	filters = list(filters or [])
	or_filters = []
	if search:
		for field in search_fields or ["name"]:
			or_filters.append([doctype, field, "like", f"%{search}%"])
	return [d.name for d in frappe.get_list(
		doctype, filters=filters, or_filters=or_filters, fields=["name"], limit_page_length=0
	)]


def _po_filters(args):
	filters = [["Purchase Order", "docstatus", "<", 2]]
	if args.get("po_status") and args.po_status != "All PO Status":
		filters.append(["Purchase Order", "status", "=", args.po_status])
	if args.get("supplier") and args.supplier != "All Suppliers":
		filters.append(["Purchase Order", "supplier", "=", args.supplier])
	return filters


def _po_names(args):
	names = _permitted_names(
		"Purchase Order", _po_filters(args), args.search,
		["name", "supplier", "supplier_name"]
	)
	if args.get("batch") and args.batch != "All Batches":
		linked = _batch_po_map(names).get(args.batch, set())
		names = [name for name in names if name in linked]
	return names


def _po_rows(names):
	if not names:
		return []
	return frappe.get_all("Purchase Order", filters={"name": ["in", names]}, fields=[
		"name", "supplier", "supplier_name", "transaction_date", "schedule_date", "status", "docstatus",
		"currency", "grand_total", "total_qty", "per_received", "per_billed", "modified"
	], order_by="transaction_date desc, modified desc")


def _linked_docs(po_names):
	result = {"receipts": defaultdict(list), "invoices": defaultdict(list)}
	if not po_names:
		return result
	for doctype, child, key in (
		("Purchase Receipt", "Purchase Receipt Item", "receipts"),
		("Purchase Invoice", "Purchase Invoice Item", "invoices"),
	):
		if not frappe.has_permission(doctype, "read"):
			continue
		parents = _permitted_names(doctype, [[doctype, "docstatus", "=", 1]])
		if not parents:
			continue
		rows = frappe.get_all(child, filters={"purchase_order": ["in", po_names], "parent": ["in", parents]},
			fields=["purchase_order", "parent"], distinct=True)
		for row in rows:
			result[key][row.purchase_order].append(row.parent)
	return result


def _exception_rows(po_rows):
	today = getdate(nowdate())
	rows = []
	for po in po_rows:
		reasons = []
		severity = "Medium"
		if po.docstatus == 1 and po.schedule_date and getdate(po.schedule_date) < today and flt(po.per_received) < 100:
			reasons.append(_("Overdue receipt"))
			severity = "Critical"
		if po.docstatus != 0 and flt(po.per_received) < 100:
			reasons.append(_("GRN incomplete ({0}%)").format(round(flt(po.per_received), 1)))
		if po.docstatus != 0 and flt(po.per_billed) < 100:
			reasons.append(_("Invoice incomplete ({0}%)").format(round(flt(po.per_billed), 1)))
		if reasons:
			rows.append(frappe._dict(
				name=f"PO:{po.name}", purchase_order=po.name, supplier=po.supplier_name or po.supplier,
				severity=severity, reason=" · ".join(reasons), due_date=po.schedule_date,
				status=po.status,
			))
	return rows


def _batch_link_field():
	return _field("Purchase Order", ["polo_batch", "batch", "batch_no", "procurement_batch"], "Batch")


def _vehicle_link_field():
	for dt in ("Purchase Order Item", "Purchase Order"):
		field = _field(dt, ["vehicle", "vehicle_no", "polo_vehicle"], "Vehicle")
		if field:
			return dt, field
	return None, None


def _batch_po_map(po_names):
	result = defaultdict(set)
	field = _batch_link_field()
	if field and po_names:
		for row in frappe.get_all("Purchase Order", filters={"name": ["in", po_names], field: ["is", "set"]}, fields=["name", field]):
			result[row.get(field)].add(row.name)
	# Standard Batch can point at a PO or a receipt whose items point at a PO.
	batch_names = _permitted_names("Batch")
	if batch_names:
		for row in frappe.get_all("Batch", filters={"name": ["in", batch_names], "reference_doctype": "Purchase Order"}, fields=["name", "reference_name"]):
			if row.reference_name in po_names:
				result[row.name].add(row.reference_name)
		pr_refs = frappe.get_all("Batch", filters={"name": ["in", batch_names], "reference_doctype": "Purchase Receipt"}, fields=["name", "reference_name"])
		if pr_refs:
			pr_to_batch = {r.reference_name: r.name for r in pr_refs}
			for item in frappe.get_all("Purchase Receipt Item", filters={"parent": ["in", list(pr_to_batch)], "purchase_order": ["in", po_names]}, fields=["parent", "purchase_order"], distinct=True):
				result[pr_to_batch[item.parent]].add(item.purchase_order)
	return result


def _vehicle_po_map(po_names):
	result = defaultdict(set)
	dt, field = _vehicle_link_field()
	if not field or not po_names:
		return result
	if dt == "Purchase Order":
		rows = frappe.get_all(dt, filters={"name": ["in", po_names], field: ["is", "set"]}, fields=["name", field])
		for row in rows:
			result[row.get(field)].add(row.name)
	else:
		rows = frappe.get_all(dt, filters={"parent": ["in", po_names], field: ["is", "set"]}, fields=["parent", field])
		for row in rows:
			result[row.get(field)].add(row.parent)
	return result


def _po_batch_map(po_names):
	result = {}
	for batch, names in _batch_po_map(po_names).items():
		for name in names:
			result[name] = batch
	return result


def _procurement_state(pos):
	if not pos:
		return {"readiness": 0, "stage": "Unlinked", "blocker": _("No linked purchase order"), "next_action": _("Link vehicle to PO")}
	received = min(flt(po.per_received) for po in pos)
	billed = min(flt(po.per_billed) for po in pos)
	readiness = min(received, billed)
	if received < 100:
		return {"readiness": readiness, "stage": "L2", "blocker": _("GRN pending"), "next_action": _("Complete goods receipt")}
	if billed < 100:
		return {"readiness": readiness, "stage": "L3", "blocker": _("Invoice awaited"), "next_action": _("Submit purchase invoice")}
	return {"readiness": 100, "stage": "L5", "blocker": _("Clear"), "next_action": _("Ready for release")}


@frappe.whitelist()
def get_dashboard_summary(filters=None, **kwargs):
	_require_read("Purchase Order")
	args = _args(**kwargs)
	po_rows = _po_rows(_po_names(args))
	linked = _linked_docs([r.name for r in po_rows])
	tracker_args = {**kwargs, "page": 1, "page_length": 100}
	vehicles = get_vehicle_tracker(filters=filters, summary_only=1, **tracker_args)
	exceptions = _exception_rows(po_rows)
	return {
		"cards": [
			{"key": "supplier_pos", "label": _("Supplier POs"), "value": len(po_rows), "note": _("Active purchase orders"), "color": "blue", "entity": "po"},
			{"key": "invoices", "label": _("Invoice Received"), "value": len({x for v in linked["invoices"].values() for x in v}), "note": _("Submitted linked invoices"), "color": "purple", "entity": "invoice"},
			{"key": "grns", "label": _("GRN Completed"), "value": len({x for v in linked["receipts"].values() for x in v}), "note": _("Linked goods receipts"), "color": "teal", "entity": "grn"},
			{"key": "vehicles", "label": _("Vehicles Kit Ready"), "value": f"{vehicles['ready']}/{vehicles['total']}", "note": _("Based on linked procurement"), "color": "green", "entity": "vehicle"},
			{"key": "exceptions", "label": _("Critical Exceptions"), "value": len([x for x in exceptions if x.severity == "Critical"]), "note": _("Overdue or incomplete POs"), "color": "red", "entity": "exception"},
		],
		"filters": {
			"batches": ["All Batches"] + _permitted_names("Batch"),
			"po_statuses": ["All PO Status"] + sorted({r.status for r in po_rows if r.status}),
			"suppliers": ["All Suppliers"] + [r.name for r in frappe.get_list("Supplier", fields=["name"], order_by="supplier_name", limit_page_length=0)],
		},
	}


@frappe.whitelist()
def get_batch_list(filters=None, **kwargs):
	_require_read("Batch")
	args = _args(**kwargs)
	po_names = _po_names(args) if frappe.has_permission("Purchase Order", "read") else []
	po_map = _batch_po_map(po_names)
	filters_list = []
	if args.get("batch") and args.batch != "All Batches":
		filters_list.append(["Batch", "name", "=", args.batch])
	batch_names = _permitted_names("Batch", filters_list, args.search, ["name", "batch_id", "item", "supplier"])
	if args.get("supplier") and args.supplier != "All Suppliers":
		batch_names = [n for n in batch_names if any(p in po_names for p in po_map.get(n, set()))]
	rows = frappe.get_all("Batch", filters={"name": ["in", batch_names]}, fields=[
		"name", "batch_id", "item", "item_name", "supplier", "creation", "modified", "disabled",
		"manufacturing_date", "expiry_date", "batch_qty", "description", "reference_doctype", "reference_name"
	], order_by="creation desc") if batch_names else []
	po_by_name = {r.name: r for r in _po_rows(po_names)}
	data = []
	for row in rows:
		pos = [po_by_name[n] for n in po_map.get(row.name, set()) if n in po_by_name]
		ready = sum(1 for p in pos if flt(p.per_received) >= 100 and flt(p.per_billed) >= 100)
		status = "Disabled" if row.disabled else ("Completed" if pos and ready == len(pos) else "In Progress" if pos else "Unlinked")
		data.append({**row, "status": status, "po_count": len(pos), "total_value": sum(flt(p.grand_total) for p in pos),
			"currency": pos[0].currency if pos else None, "vehicles_ready": ready, "vehicles_total": len(pos),
			"workflow_summary": _("{0} linked PO(s); {1} fully received and invoiced").format(len(pos), ready) if pos else _("No procurement link available")})
	return _paginate(data, args)


@frappe.whitelist()
def get_batch_detail(name):
	_require_read("Batch")
	if not frappe.has_permission("Batch", "read", name):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	doc = frappe.get_doc("Batch", name)
	po_names = _po_names(_args()) if frappe.has_permission("Purchase Order", "read") else []
	linked = list(_batch_po_map(po_names).get(name, set()))
	return _detail_payload("Batch", doc, linked)


@frappe.whitelist()
def get_po_tracker(filters=None, **kwargs):
	_require_read("Purchase Order")
	args = _args(**kwargs)
	rows = _po_rows(_po_names(args))
	linked = _linked_docs([r.name for r in rows])
	po_names = [r.name for r in rows]
	batch_map = _po_batch_map(po_names)
	vehicle_map = _vehicle_po_map(po_names)
	po_vehicles = defaultdict(list)
	for vehicle, names in vehicle_map.items():
		for name in names:
			po_vehicles[name].append(vehicle)
	dispatch_field = _field("Purchase Order", ["whatsapp_dispatch", "whatsapp_status", "dispatch_status"])
	dispatch_by_po = {}
	if dispatch_field and po_names:
		dispatch_by_po = {row.name: row.get(dispatch_field) for row in frappe.get_all(
			"Purchase Order", filters={"name": ["in", po_names]}, fields=["name", dispatch_field]
		)}
	for row in rows:
		row.receipts = linked["receipts"].get(row.name, [])
		row.invoices = linked["invoices"].get(row.name, [])
		row.batch = batch_map.get(row.name)
		row.vehicles = po_vehicles.get(row.name, [])
		row.grn_percent = flt(row.per_received)
		row.whatsapp_dispatch = dispatch_by_po.get(row.name) or (_("Not Set") if dispatch_field else _("Not Configured"))
	return _paginate(rows, args)


@frappe.whitelist()
def get_po_detail(name):
	_require_read("Purchase Order")
	if not frappe.has_permission("Purchase Order", "read", name):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	doc = frappe.get_doc("Purchase Order", name)
	return _detail_payload("Purchase Order", doc, [name])


@frappe.whitelist()
def get_vehicle_tracker(filters=None, summary_only=0, **kwargs):
	if not _exists("Vehicle") or not frappe.has_permission("Vehicle", "read"):
		return {"data": [], "total": 0, "ready": 0, "page": 1, "page_length": 20, "has_more": False}
	args = _args(**kwargs)
	names = _permitted_names("Vehicle", [], args.search, ["name", "license_plate", "make", "model", "chassis_no"])
	rows = frappe.get_all("Vehicle", filters={"name": ["in", names]}, fields=["name", "license_plate", "make", "model", "chassis_no", "color", "location", "creation", "modified"], order_by="modified desc") if names else []
	po_names = _po_names(args) if frappe.has_permission("Purchase Order", "read") else []
	po_map = _vehicle_po_map(po_names)
	po_by_name = {r.name: r for r in _po_rows(po_names)}
	batch_map = _po_batch_map(po_names)
	item_rows = frappe.get_all("Purchase Order Item", filters={"parent": ["in", po_names]}, fields=["parent", "qty", "received_qty"]) if po_names else []
	items_by_po = defaultdict(list)
	for item in item_rows:
		items_by_po[item.parent].append(item)
	ready_count = 0
	for row in rows:
		pos = [po_by_name[p] for p in po_map.get(row.name, set()) if p in po_by_name]
		state = _procurement_state(pos)
		row.po_count = len(pos)
		row.ready = bool(pos) and state["readiness"] >= 100
		row.status = _("Kit Ready") if row.ready else (_("Procurement In Progress") if pos else _("No Procurement Link"))
		row.batch = next((batch_map.get(po.name) for po in pos if batch_map.get(po.name)), None)
		row.stage = state["stage"]
		row.readiness = state["readiness"]
		row.primary_blocker = state["blocker"]
		row.next_action = state["next_action"]
		row.ordered_qty = sum(flt(po.total_qty) for po in pos)
		row.missing_parts = sum(1 for po in pos for item in items_by_po.get(po.name, []) if flt(item.received_qty) < flt(item.qty))
		row.kitting_stage = _("Ready") if row.ready else (_("Awaiting GRN") if pos and min(flt(p.per_received) for p in pos) < 100 else _("Awaiting Invoice") if pos else _("Not Linked"))
		ready_count += cint(row.ready)
	if cint(summary_only):
		return {"total": len(rows), "ready": ready_count}
	result = _paginate(rows, args)
	result["ready"] = ready_count
	return result


@frappe.whitelist()
def get_vehicle_detail(name):
	_require_read("Vehicle")
	if not frappe.has_permission("Vehicle", "read", name):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	doc = frappe.get_doc("Vehicle", name)
	po_names = _po_names(_args()) if frappe.has_permission("Purchase Order", "read") else []
	linked = list(_vehicle_po_map(po_names).get(name, set()))
	return _detail_payload("Vehicle", doc, linked)


@frappe.whitelist()
def get_exceptions(filters=None, **kwargs):
	_require_read("Purchase Order")
	args = _args(**kwargs)
	pos = _po_rows(_po_names(args))
	rows = _exception_rows(pos)
	vehicles = get_vehicle_tracker(filters=filters, page=1, page_length=100, **{k: v for k, v in kwargs.items() if k not in ("page", "page_length")})
	columns = {
		"whatsapp": {"label": _("WhatsApp Dispatch Failed"), "tone": "red", "items": []},
		"invoice": {"label": _("Invoice Awaited"), "tone": "amber", "items": []},
		"grn": {"label": _("Partial GRN"), "tone": "amber", "items": []},
		"hold": {"label": _("On Hold / Cancelled"), "tone": "red", "items": []},
		"vehicle": {"label": _("Vehicle Blockers"), "tone": "purple", "items": []},
	}
	batch_map = _po_batch_map([po.name for po in pos])
	for po in pos:
		item = {"name": f"PO:{po.name}", "purchase_order": po.name, "supplier": po.supplier_name or po.supplier, "status": po.status, "batch": batch_map.get(po.name)}
		if po.docstatus == 1 and flt(po.per_billed) < 100:
			columns["invoice"]["items"].append({**item, "note": _("Invoice not submitted")})
		if po.docstatus == 1 and flt(po.per_received) < 100:
			columns["grn"]["items"].append({**item, "note": _("GRN {0}% complete").format(round(flt(po.per_received), 1))})
		if po.status in ("On Hold", "Closed", "Cancelled"):
			columns["hold"]["items"].append({**item, "note": po.status})
	for vehicle in vehicles.get("data", []):
		if not vehicle.ready:
			columns["vehicle"]["items"].append({"name": vehicle.name, "vehicle": vehicle.name, "batch": vehicle.batch, "readiness": vehicle.readiness, "note": vehicle.primary_blocker})
	result = _paginate(rows, args)
	result["columns"] = columns
	return result


@frappe.whitelist()
def get_exception_detail(name):
	po = name.split(":", 1)[-1]
	data = get_po_detail(po)
	rows = _exception_rows(_po_rows([po]))
	data["exception"] = rows[0] if rows else None
	return data


@frappe.whitelist()
def get_leadership_summary(filters=None, **kwargs):
	_require_read("Purchase Order")
	args = _args(**kwargs)
	rows = _po_rows(_po_names(args))
	value = sum(flt(r.grand_total) for r in rows)
	vehicle_args = {**kwargs, "page": 1, "page_length": 100}
	vehicles = get_vehicle_tracker(filters=filters, summary_only=1, **vehicle_args)
	exceptions = _exception_rows(rows)
	metrics = [
		{"metric": _("Active procurement batches"), "value": len(_batch_po_map([r.name for r in rows])), "notes": _("Focus on blocker-active batches first")},
		{"metric": _("Supplier POs open"), "value": sum(1 for r in rows if r.status not in ("Completed", "Closed", "Cancelled")), "notes": _("Invoices and receipts need follow-up")},
		{"metric": _("Vehicles kit ready"), "value": f"{vehicles['ready']}/{vehicles['total']}", "notes": _("Vehicles below readiness threshold")},
		{"metric": _("Partial GRNs"), "value": sum(1 for r in rows if 0 < flt(r.per_received) < 100), "notes": _("Supplier shortages may be delaying closure")},
		{"metric": _("Critical exceptions"), "value": len([r for r in exceptions if r.severity == "Critical"]), "notes": _("Escalate failed dispatch or GRN issues")},
		{"metric": _("Open PO value"), "value": value, "currency": rows[0].currency if rows else None, "notes": _("Across {0} POs").format(len(rows))},
	]
	return {
		"total_value": value, "po_count": len(rows),
		"received_pct": round(sum(flt(r.per_received) for r in rows) / len(rows), 1) if rows else 0,
		"billed_pct": round(sum(flt(r.per_billed) for r in rows) / len(rows), 1) if rows else 0,
		"critical_exceptions": len([r for r in exceptions if r.severity == "Critical"]),
		"metrics": metrics,
		"by_supplier": _supplier_summary(rows),
	}


@frappe.whitelist()
def export_csv(tab="po", filters=None, **kwargs):
	args = _args(**kwargs)
	export_args = {**kwargs, "page": 1, "page_length": 100}
	if tab == "batches":
		result = get_batch_list(filters=filters, **export_args)
	elif tab == "vehicles":
		result = get_vehicle_tracker(filters=filters, **export_args)
	elif tab == "exceptions":
		result = get_exceptions(filters=filters, **export_args)
	else:
		result = get_po_tracker(filters=filters, **export_args)
	rows = result.get("data", [])
	output = io.StringIO()
	if rows:
		fields = [k for k, v in rows[0].items() if not isinstance(v, (list, dict))]
		writer = csv.DictWriter(output, fieldnames=fields, extrasaction="ignore")
		writer.writeheader()
		writer.writerows(rows)
	frappe.local.response.filename = f"polo-{tab}.csv"
	frappe.local.response.filecontent = output.getvalue()
	frappe.local.response.type = "download"


def _paginate(rows, args):
	total = len(rows)
	start = (args.page - 1) * args.page_length
	return {"data": rows[start:start + args.page_length], "total": total, "page": args.page,
		"page_length": args.page_length, "has_more": start + args.page_length < total}


def _supplier_summary(rows):
	grouped = defaultdict(lambda: {"po_count": 0, "value": 0, "received_pct": 0})
	for row in rows:
		key = row.supplier_name or row.supplier
		grouped[key]["po_count"] += 1
		grouped[key]["value"] += flt(row.grand_total)
		grouped[key]["received_pct"] += flt(row.per_received)
	for value in grouped.values():
		value["received_pct"] = round(value["received_pct"] / value["po_count"], 1)
	return [{"supplier": k, **v} for k, v in sorted(grouped.items(), key=lambda x: x[1]["value"], reverse=True)]


def _detail_payload(doctype, doc, po_names):
	linked = _linked_docs(po_names)
	pos = _po_rows(po_names)
	receipt_names = sorted({x for v in linked["receipts"].values() for x in v})
	invoice_names = sorted({x for v in linked["invoices"].values() for x in v})
	supplier_names = sorted({p.supplier for p in pos if p.supplier})
	suppliers = frappe.get_all("Supplier", filters={"name": ["in", supplier_names]}, fields=["name", "supplier_name", "supplier_group", "country", "tax_id"]) if supplier_names and frappe.has_permission("Supplier", "read") else []
	receipts = frappe.get_all("Purchase Receipt", filters={"name": ["in", receipt_names]}, fields=["name", "supplier", "posting_date", "status", "currency", "grand_total", "total_qty", "docstatus"]) if receipt_names and frappe.has_permission("Purchase Receipt", "read") else []
	invoices = frappe.get_all("Purchase Invoice", filters={"name": ["in", invoice_names]}, fields=["name", "supplier", "posting_date", "due_date", "status", "currency", "grand_total", "outstanding_amount", "docstatus"]) if invoice_names and frappe.has_permission("Purchase Invoice", "read") else []
	batch_map = _batch_po_map(po_names) if frappe.has_permission("Batch", "read") else {}
	batch_names = [name for name, names in batch_map.items() if names.intersection(po_names)]
	batches = frappe.get_all("Batch", filters={"name": ["in", batch_names]}, fields=["name", "batch_id", "item", "supplier", "manufacturing_date", "expiry_date", "batch_qty"]) if batch_names else []
	vehicle_map = _vehicle_po_map(po_names) if _exists("Vehicle") and frappe.has_permission("Vehicle", "read") else {}
	vehicle_names = [name for name, names in vehicle_map.items() if names.intersection(po_names)]
	vehicles = frappe.get_all("Vehicle", filters={"name": ["in", vehicle_names]}, fields=["name", "license_plate", "make", "model", "chassis_no", "location"]) if vehicle_names else []
	timeline = []
	for dt, names in (("Purchase Order", po_names), ("Purchase Receipt", receipt_names), ("Purchase Invoice", invoice_names)):
		if names and frappe.has_permission(dt, "read"):
			for row in frappe.get_all(dt, filters={"name": ["in", names]}, fields=["name", "creation", "modified", "owner", "docstatus"]):
				timeline.append({"doctype": dt, **row})
	return {
		"doctype": doctype, "document": doc.as_dict(no_nulls=True), "purchase_orders": pos,
		"suppliers": suppliers, "purchase_receipts": receipts, "purchase_invoices": invoices,
		"batches": batches, "vehicles": vehicles,
		"timeline": sorted(timeline, key=lambda x: str(x.get("creation")), reverse=True),
	}
