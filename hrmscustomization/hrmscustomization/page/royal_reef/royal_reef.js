frappe.pages["royal-reef"].on_page_load = function (wrapper) {
	new PoloDashboard(wrapper);
};

class PoloDashboard {
	constructor(wrapper) {
		this.page = frappe.ui.make_app_page({ parent: wrapper, title: __("ROYAL REEF"), single_column: true });
		this.activeTab = "batches";
		this.pageNo = 1;
		this.renderShell();
		this.bindEvents();
		this.refresh();
	}

	renderShell() {
		this.page.main.html(`
			<div class="polo-dashboard">
				<div class="polo-summary" aria-live="polite"></div>
				<div class="polo-toolbar">
					<select data-filter="batch" aria-label="${__("Batch")}"><option>${__("All Batches")}</option></select>
					<select data-filter="po_status" aria-label="${__("PO Status")}"><option>${__("All PO Status")}</option></select>
					<select data-filter="supplier" aria-label="${__("Supplier")}"><option>${__("All Suppliers")}</option></select>
					<div class="polo-search"><span class="octicon octicon-search"></span><input data-filter="search" placeholder="${__("Search PO, supplier, vehicle")}" /></div>
					<button class="btn btn-default btn-sm" data-action="refresh">${__("Refresh")}</button>
					<button class="btn btn-default btn-sm" data-action="export">${__("Export CSV")}</button>
				</div>
				<div class="polo-tabs" role="tablist">
					${["Batches", "Overview", "PO Tracker", "Vehicle Tracker", "Exceptions", "Leadership"].map((label, i) => `<button role="tab" data-tab="${["batches", "overview", "po", "vehicles", "exceptions", "leadership"][i]}" class="${i === 0 ? "active" : ""}">${__(label)}</button>`).join("")}
				</div>
				<div class="polo-content"></div>
				<div class="polo-pagination"></div>
			</div>
			<div class="polo-drawer-overlay" hidden></div>
			<aside class="polo-drawer" aria-hidden="true"><div class="polo-drawer-head"><div><small>${__("ROYAL REEF")}</small><h3></h3></div><button class="polo-close" aria-label="${__("Close")}">×</button></div><div class="polo-drawer-body"></div></aside>`);
		this.$root = this.page.main.find(".polo-dashboard");
		this.$content = this.$root.find(".polo-content");
	}

	bindEvents() {
		this.$root.on("click", "[data-tab]", (e) => {
			this.activeTab = e.currentTarget.dataset.tab;
			this.pageNo = 1;
			this.$root.find("[data-tab]").removeClass("active");
			$(e.currentTarget).addClass("active");
			this.loadTab();
		});
		this.$root.on("change", "select[data-filter]", () => { this.pageNo = 1; this.refresh(); });
		let timer;
		this.$root.on("input", "input[data-filter=search]", () => {
			clearTimeout(timer);
			timer = setTimeout(() => { this.pageNo = 1; this.refresh(); }, 350);
		});
		this.$root.on("click", "[data-action=refresh]", () => this.refresh());
		this.$root.on("click", "[data-action=export]", () => this.exportCsv());
		this.$root.on("click", "[data-open]", (e) => this.openDrawer(e.currentTarget.dataset.open, e.currentTarget.dataset.name || ""));
		this.$root.on("click", "[data-page]", (e) => { this.pageNo = Number(e.currentTarget.dataset.page); this.loadTab(); });
		this.page.main.on("click", ".polo-close,.polo-drawer-overlay", () => this.closeDrawer());
		$(document).on("keydown.polo-dashboard", (e) => { if (e.key === "Escape") this.closeDrawer(); });
		$(this.page.wrapper).on("remove", () => $(document).off("keydown.polo-dashboard"));
	}

	filters() {
		const value = (key) => this.$root.find(`[data-filter=${key}]`).val() || "";
		return { batch: value("batch"), po_status: value("po_status"), supplier: value("supplier"), search: value("search"), page: this.pageNo, page_length: 20 };
	}

	async call(method, args = {}) {
		const response = await frappe.call({ method: `hrmscustomization.api.polo_dashboard.${method}`, args });
		return response.message || {};
	}

	async refresh() {
		this.renderLoading();
		try {
			const summary = await this.call("get_dashboard_summary", this.filters());
			this.renderSummary(summary.cards || []);
			this.updateFilterOptions(summary.filters || {});
			await this.loadTab();
		} catch (error) {
			this.renderError(error);
		}
	}

	renderSummary(cards) {
		this.$root.find(".polo-summary").html(cards.map((card) => `
			<button class="polo-summary-card ${frappe.utils.escape_html(card.color)}" data-open="${frappe.utils.escape_html(card.entity)}">
				<span>${frappe.utils.escape_html(card.label)}</span><strong>${frappe.utils.escape_html(String(card.value))}</strong><small>${frappe.utils.escape_html(card.note)}</small>
			</button>`).join(""));
	}

	updateFilterOptions(filters) {
		const mapping = { batch: filters.batches, po_status: filters.po_statuses, supplier: filters.suppliers };
		Object.entries(mapping).forEach(([key, values]) => {
			if (!values) return;
			const $select = this.$root.find(`[data-filter=${key}]`);
			const current = $select.val();
			$select.html(values.map((v) => `<option value="${frappe.utils.escape_html(v)}">${frappe.utils.escape_html(v)}</option>`).join(""));
			if (values.includes(current)) $select.val(current);
		});
	}

	async loadTab() {
		this.renderLoading();
		try {
			if (this.activeTab === "overview") return this.renderOverview(await this.call("get_vehicle_tracker", this.filters()));
			if (this.activeTab === "leadership") return this.renderLeadership(await this.call("get_leadership_summary", this.filters()));
			const methods = { batches: "get_batch_list", po: "get_po_tracker", vehicles: "get_vehicle_tracker", exceptions: "get_exceptions" };
			const result = await this.call(methods[this.activeTab], this.filters());
			this.renderList(result);
		} catch (error) {
			this.renderError(error);
		}
	}

	renderLoading() {
		this.$content.html(`<div class="polo-loading"><span></span><span></span><span></span></div>`);
	}

	renderError(error) {
		const message = error?.message || __("Unable to load dashboard data.");
		this.$content.html(`<div class="polo-state polo-error">${frappe.utils.escape_html(message)}</div>`);
	}

	renderList(result) {
		const rows = result.data || [];
		if (!rows.length) {
			this.$content.html(`<div class="polo-state"><div class="polo-empty-icon">⌁</div><h4>${__("No records found")}</h4><p>${__("Try changing the filters or create linked ERPNext records.")}</p></div>`);
			this.renderPagination(result);
			return;
		}
		if (this.activeTab === "batches") this.renderBatches(rows);
		else if (this.activeTab === "po") this.renderTable(rows, "po");
		else if (this.activeTab === "vehicles") this.renderTable(rows, "vehicle");
		else this.renderExceptions(result);
		this.renderPagination(result);
	}

	renderBatches(rows) {
		this.$content.html(`<div class="polo-batch-list">${rows.map((row) => `
			<button class="polo-batch-card" data-open="batch" data-name="${this.e(row.name)}">
				<div class="polo-card-head"><div><strong>${this.e(row.batch_id || row.name)}</strong><small>${__("Created")} ${frappe.datetime.str_to_user(row.creation)}</small></div><span class="polo-badge ${this.badge(row.status)}">${this.e(row.status)}</span></div>
				<div class="polo-card-metrics"><div><small>${__("Vehicles Ready")}</small><b>${row.vehicles_ready}/${row.vehicles_total}</b></div><div><small>${__("Supplier POs")}</small><b>${row.po_count}</b></div><div><small>${__("Total Value")}</small><b>${this.money(row.total_value, row.currency)}</b></div></div>
				<div class="polo-workflow"><i class="${row.status === "Completed" ? "done" : ""}"></i><span>${this.e(row.workflow_summary)}</span><b>›</b></div>
			</button>`).join("")}</div>`);
	}

	renderTable(rows, type) {
		const config = {
			po: { title: __("Supplier PO Tracker"), heads: ["Batch", "PO ID", "Supplier", "Date", "Status", "WhatsApp Dispatch", "GRN %", "Vehicles"], cells: (r) => [r.batch || "—", `<a>${this.e(r.name)}</a>`, this.e(r.supplier_name || r.supplier), frappe.datetime.str_to_user(r.transaction_date), this.status(r.status), this.status(r.whatsapp_dispatch), this.progress(r.grn_percent), this.e((r.vehicles || []).join(", ") || "—")] },
			vehicle: { title: __("Vehicle Kit Readiness"), heads: ["Vehicle", "Batch", "Stage", "Readiness", "Missing Parts", "Kitting Stage"], cells: (r) => [`<a>${this.e(r.license_plate || r.name)}</a>`, this.e(r.batch || "—"), this.e(r.stage), this.progress(r.readiness), r.missing_parts, this.status(r.kitting_stage)] }
		}[type];
		this.$content.html(`<div class="polo-panel-title">${config.title}</div><div class="polo-table-wrap"><table class="polo-table"><thead><tr>${config.heads.map((h) => `<th>${__(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr tabindex="0" data-open="${type}" data-name="${this.e(r.name)}">${config.cells(r).map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
	}

	renderOverview(result) {
		const rows = result.data || [];
		this.$content.html(`<div class="polo-panel-title">${__("Batch Progress / Vehicle Readiness")}</div>${rows.length ? `<div class="polo-table-wrap"><table class="polo-table"><thead><tr>${["Vehicle", "Batch", "Stage", "Kit Readiness", "Ordered", "Primary Blocker", "Next Action"].map((h) => `<th>${__(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr data-open="vehicle" data-name="${this.e(r.name)}"><td><a>${this.e(r.license_plate || r.name)}</a></td><td>${this.e(r.batch || "—")}</td><td>${this.e(r.stage)}</td><td>${this.progress(r.readiness)}</td><td>${r.ordered_qty || 0}</td><td>${this.e(r.primary_blocker)}</td><td>${this.e(r.next_action)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="polo-state">${__("No linked vehicles found")}</div>`}`);
		this.$root.find(".polo-pagination").empty();
	}

	renderLeadership(data) {
		const rows = data.metrics || [];
		this.$content.html(`<div class="polo-panel-title">${__("Leadership Snapshot")}</div><div class="polo-table-wrap"><table class="polo-table polo-leadership"><thead><tr><th>${__("Metric")}</th><th>${__("Value")}</th><th>${__("Notes")}</th></tr></thead><tbody>${rows.map((r, index) => `<tr class="${index === 0 ? "highlight" : ""}"><td><strong>${this.e(r.metric)}</strong></td><td>${r.currency ? this.money(r.value, r.currency) : this.e(r.value)}</td><td>${this.e(r.notes)}</td></tr>`).join("")}</tbody></table></div>`);
		this.$root.find(".polo-pagination").empty();
	}

	renderExceptions(result) {
		const columns = result.columns || {};
		this.$content.html(`<div class="polo-panel-title">${__("Exceptions")}</div><div class="polo-exception-board">${Object.entries(columns).map(([key, column]) => `<section><header><strong>${this.e(column.label)}</strong><span class="polo-count ${this.e(column.tone)}">${column.items.length}</span></header><div class="polo-exception-lane">${column.items.length ? column.items.map((item) => `<button data-open="${key === "vehicle" ? "vehicle" : "exception"}" data-name="${this.e(item.name)}"><strong>${this.e(item.purchase_order || item.vehicle || item.name)}</strong><span>${this.e(item.supplier || item.batch || "")}</span>${item.readiness !== undefined ? this.progress(item.readiness) : ""}<small>${this.e(item.note || item.status || "")}</small></button>`).join("") : `<div class="polo-clear">${__("Clear")}</div>`}</div></section>`).join("")}</div>`);
	}

	metric(label, value) { return `<div class="polo-kpi"><small>${label}</small><strong>${value}</strong></div>`; }

	renderPagination(result) {
		if (!result.total) return this.$root.find(".polo-pagination").empty();
		const pages = Math.ceil(result.total / result.page_length);
		this.$root.find(".polo-pagination").html(`<span>${__("{0} records", [result.total])}</span><div><button class="btn btn-default btn-sm" data-page="${result.page - 1}" ${result.page <= 1 ? "disabled" : ""}>${__("Previous")}</button><span>${result.page} / ${pages}</span><button class="btn btn-default btn-sm" data-page="${result.page + 1}" ${!result.has_more ? "disabled" : ""}>${__("Next")}</button></div>`);
	}

	async openDrawer(type, name) {
		const $drawer = this.page.main.find(".polo-drawer");
		this.page.main.find(".polo-drawer-overlay").prop("hidden", false);
		$drawer.addClass("open").attr("aria-hidden", "false");
		$drawer.find("h3").text(name || this.label(type));
		$drawer.find(".polo-drawer-body").html(`<div class="polo-loading"><span></span><span></span><span></span></div>`);
		try {
			let data;
			const method = { batch: "get_batch_detail", po: "get_po_detail", vehicle: "get_vehicle_detail", exception: "get_exception_detail" }[type];
			if (method && name) data = await this.call(method, { name });
			else if (["invoice", "grn", "po", "vehicle", "exception"].includes(type)) {
				data = await this.call(type === "vehicle" ? "get_vehicle_tracker" : type === "exception" ? "get_exceptions" : "get_po_tracker", { ...this.filters(), page: 1, page_length: 20 });
				data = { overview: true, document: { records: data.total, note: this.label(type) }, rows: data.data };
			}
			this.renderDrawer(data || {});
		} catch (error) {
			$drawer.find(".polo-drawer-body").html(`<div class="polo-state polo-error">${this.e(error.message || __("Unable to load details"))}</div>`);
		}
	}

	renderDrawer(data) {
		const $body = this.page.main.find(".polo-drawer-body");
		const doc = data.document || {};
		const hidden = new Set(["doctype", "items", "taxes", "pricing_rules", "__onload"]);
		const fields = Object.entries(doc).filter(([k, v]) => !hidden.has(k) && v !== null && v !== "" && typeof v !== "object").slice(0, 24);
		const links = [];
		if (data.doctype && doc.name) links.push([data.doctype, doc.name]);
		(data.purchase_orders || []).forEach((x) => links.push(["Purchase Order", x.name]));
		(data.purchase_receipts || []).forEach((x) => links.push(["Purchase Receipt", x.name || x]));
		(data.purchase_invoices || []).forEach((x) => links.push(["Purchase Invoice", x.name || x]));
		(data.batches || []).forEach((x) => links.push(["Batch", x.name || x]));
		(data.vehicles || []).forEach((x) => links.push(["Vehicle", x.name || x]));
		$body.html(`
			${data.exception ? `<div class="polo-drawer-alert"><strong>${this.e(data.exception.severity)}</strong><p>${this.e(data.exception.reason)}</p></div>` : ""}
			<section><h4>${__("Details")}</h4><div class="polo-detail-grid">${fields.map(([k, v]) => `<div><small>${this.e(frappe.model.unscrub(k))}</small><span>${this.e(String(v))}</span></div>`).join("")}</div></section>
			${links.length ? `<section><h4>${__("Related Documents")}</h4><div class="polo-doc-links">${links.map(([dt, n]) => `<button class="btn btn-default btn-sm" data-doctype="${this.e(dt)}" data-docname="${this.e(n)}">${this.e(dt)} · ${this.e(n)}</button>`).join("")}</div></section>` : ""}
			${(data.suppliers || []).length ? `<section><h4>${__("Suppliers")}</h4>${data.suppliers.map((s) => `<p>${this.e(s.supplier_name || s.name)} <small>${this.e(s.country || "")}</small></p>`).join("")}</section>` : ""}
			${this.relatedDetails(__("Goods Receipts"), data.purchase_receipts)}
			${this.relatedDetails(__("Invoices"), data.purchase_invoices)}
			${this.relatedDetails(__("Batches"), data.batches)}
			${this.relatedDetails(__("Vehicles"), data.vehicles)}
			${(data.timeline || []).length ? `<section><h4>${__("Timeline")}</h4><div class="polo-timeline">${data.timeline.map((t) => `<div><i></i><strong>${this.e(t.doctype)} · ${this.e(t.name)}</strong><small>${frappe.datetime.str_to_user(t.creation)} · ${this.e(t.owner)}</small></div>`).join("")}</div></section>` : ""}`);
		$body.off("click.polo").on("click.polo", "[data-doctype]", (e) => frappe.set_route("Form", e.currentTarget.dataset.doctype, e.currentTarget.dataset.docname));
	}

	relatedDetails(title, rows) {
		if (!rows?.length || typeof rows[0] !== "object") return "";
		return `<section><h4>${title}</h4><div class="polo-related">${rows.map((row) => `<div>${Object.entries(row).filter(([, value]) => value !== null && value !== "").slice(0, 8).map(([key, value]) => `<span><small>${this.e(frappe.model.unscrub(key))}</small>${this.e(value)}</span>`).join("")}</div>`).join("")}</div></section>`;
	}

	closeDrawer() {
		this.page.main.find(".polo-drawer").removeClass("open").attr("aria-hidden", "true");
		this.page.main.find(".polo-drawer-overlay").prop("hidden", true);
	}

	exportCsv() {
		const tab = { po: "po", batches: "batches", vehicles: "vehicles", exceptions: "exceptions" }[this.activeTab] || "po";
		const query = new URLSearchParams({ cmd: "hrmscustomization.api.polo_dashboard.export_csv", tab, ...this.filters() });
		window.open(`/api/method/hrmscustomization.api.polo_dashboard.export_csv?${query.toString()}`, "_blank");
	}

	money(value, currency) { return format_currency(value || 0, currency); }
	progress(value) { const number = Math.max(0, Math.min(100, Number(value || 0))); return `<div class="polo-progress"><i><b style="width:${number}%"></b></i><span>${Math.round(number)}%</span></div>`; }
	status(value) { return `<span class="polo-badge ${this.badge(value)}">${this.e(value || "—")}</span>`; }
	badge(value) { const v = String(value || "").toLowerCase(); return /critical|overdue|cancel|disabled/.test(v) ? "red" : /complete|ready|submitted/.test(v) ? "green" : /progress|draft|medium/.test(v) ? "amber" : "gray"; }
	label(type) { return ({ po: __("Supplier POs"), invoice: __("Invoices"), grn: __("Goods Receipts"), vehicle: __("Vehicles"), exception: __("Exceptions") })[type] || type; }
	e(value) { return frappe.utils.escape_html(String(value ?? "")); }
}
