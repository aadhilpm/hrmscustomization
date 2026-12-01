frappe.pages['construction-executive-dashboard'].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({ parent: wrapper, title: __('Construction Executive Dashboard'), single_column: true });
	new ConstructionExecutiveDashboard(page);
};

class ConstructionExecutiveDashboard {
	constructor(page) {
		this.page = page;
		this.method = 'hrmscustomization.hrmscustomization.page.construction_executive_dashboard.construction_executive_dashboard.get_dashboard_data';
		this.tab = 'overview';
		this.data = null;
		this.project_search = '';
		this.project_status = 'all';
		this.request_id = 0;
		this.add_styles();
		this.add_filters();
		this.render_shell();
		this.load();
	}

	add_filters() {
		this.page.add_field({ fieldname: 'company', label: __('Company'), fieldtype: 'Link', options: 'Company', default: frappe.defaults.get_user_default('Company'), change: () => this.load() });
		this.page.add_field({ fieldname: 'from_date', label: __('From Date'), fieldtype: 'Date', default: frappe.datetime.month_start(), change: () => this.load() });
		this.page.add_field({ fieldname: 'to_date', label: __('To Date'), fieldtype: 'Date', default: frappe.datetime.get_today(), change: () => this.load() });
		this.page.add_button(__('Refresh'), () => this.load(), 'primary');
		this.page.add_button(__('Export Projects'), () => this.export_projects());
	}

	add_styles() {
		if ($('#ced-styles').length) return;
		$('<style id="ced-styles">').text(`
			.ced{--ink:#142c3e;--muted:#718394;--line:#e5ebef;--teal:#087f78;--blue:#447fb4;color:var(--ink);padding:10px 8px 36px;background:linear-gradient(180deg,#f5f8fa 0,#fff 250px)}
			.ced-head{display:flex;justify-content:space-between;align-items:center;margin:14px 0 22px;padding:22px 24px;border-radius:16px;background:linear-gradient(115deg,#102e43,#164f5c);color:white;box-shadow:0 10px 24px rgba(20,52,70,.16)}.ced-head h2{font-size:24px;margin:0 0 6px;font-weight:700;letter-spacing:-.4px}.ced-head p{color:#c5d9e0;margin:0;font-size:13px}.ced-head-mark{display:flex;gap:12px;align-items:center}.ced-head-icon{display:grid;place-items:center;width:44px;height:44px;border-radius:13px;background:rgba(255,255,255,.13);color:#a9eee0;font-size:20px}.ced-period{font-size:11px;color:#d9e8ec;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.16);border-radius:20px;padding:8px 12px}
			.ced-tabs{display:flex;gap:6px;border:1px solid var(--line);background:#fff;border-radius:12px;padding:5px;margin-bottom:18px;box-shadow:0 2px 8px rgba(25,45,60,.03);width:max-content;max-width:100%}.ced-tab{border:0;border-radius:8px;background:transparent;color:var(--muted);font-weight:600;padding:9px 15px;transition:.15s}.ced-tab:hover{background:#f0f6f7;color:var(--teal)}.ced-tab.active{color:white;background:#087f78;box-shadow:0 3px 8px rgba(8,127,120,.22)}
			.ced-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px}.ced-card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px;box-shadow:0 5px 16px rgba(25,45,60,.045)}.ced-kpi{position:relative;overflow:hidden;transition:transform .16s,box-shadow .16s}.ced-kpi:hover{transform:translateY(-2px);box-shadow:0 10px 22px rgba(25,45,60,.09)}.ced-kpi:after{content:'';position:absolute;width:92px;height:92px;right:-32px;top:-38px;border-radius:50%;background:var(--tint)}.ced-kpi-top{display:flex;justify-content:space-between;align-items:center}.ced-kpi-label{font-size:12px;color:var(--muted);font-weight:600}.ced-kpi-icon{width:31px;height:31px;display:grid;place-items:center;border-radius:9px;background:var(--tint);color:var(--tone);font-size:14px}.ced-kpi-value{font-size:23px;font-weight:700;margin:12px 0 4px;letter-spacing:-.4px;color:var(--ink)}.ced-kpi-note{font-size:11px;color:var(--muted)}.ced-kpi-accent{--tone:#087f78;--tint:#e1f4f0;border-top:3px solid var(--tone)}.ced-kpi-accent.blue{--tone:#447fb4;--tint:#e8f1fb;border-color:var(--tone)}.ced-kpi-accent.gold{--tone:#be8427;--tint:#fbf2df;border-color:var(--tone)}.ced-kpi-accent.red{--tone:#bd5555;--tint:#fbeaea;border-color:var(--tone)}
			.ced-two{display:grid;grid-template-columns:1.35fr 1fr;gap:12px;margin-top:14px}.ced-section-title{font-size:15px;font-weight:700;margin:0 0 4px}.ced-subtitle{font-size:11px;color:var(--muted);margin-bottom:15px}.ced-chart{height:220px}.ced-chart svg{width:100%;height:100%;overflow:visible}.ced-legend{display:flex;gap:15px;font-size:11px;color:var(--muted);margin-top:10px}.ced-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}
			.ced-alert{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line);padding:11px 0;font-size:12px}.ced-alert:last-child{border:0}.ced-alert-label{display:flex;align-items:center;gap:9px}.ced-alert-icon{width:25px;height:25px;border-radius:8px;display:grid;place-items:center;background:#f1f5f7;color:#587184}.ced-pill{padding:5px 9px;border-radius:20px;background:#fff3df;color:#98631e;font-size:10px;font-weight:700}.ced-pill.critical{background:#fdeaea;color:#a23c3c}.ced-pill.medium{background:#eaf3fb;color:#386b89}
			.ced-table-wrap{overflow:auto}.ced-table{width:100%;border-collapse:collapse;font-size:12px;white-space:nowrap}.ced-table th{text-align:left;color:var(--muted);font-size:10px;text-transform:uppercase;letter-spacing:.05em;padding:11px 9px;background:#f7f9fa;border-bottom:1px solid var(--line)}.ced-table td{padding:12px 9px;border-bottom:1px solid #f0f3f5}.ced-table tbody tr:hover{background:#f8fbfc}.ced-project-name{font-weight:600;color:#235c70;cursor:pointer}.ced-project-name:hover{text-decoration:underline}.ced-progress{width:100px;height:7px;background:#edf1f3;border-radius:8px;display:inline-block;margin-right:6px;vertical-align:middle;overflow:hidden}.ced-progress i{height:100%;display:block;background:linear-gradient(90deg,#0c8c80,#67b9a2);border-radius:8px}.ced-negative{color:#a33d3d;font-weight:700}.ced-positive{color:#26735d;font-weight:700}.ced-group-title{font-size:14px;font-weight:700;margin:20px 0 10px}.ced-indicators{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:14px}.ced-indicator{border:1px solid var(--line);border-radius:14px;padding:16px;background:#fff;box-shadow:0 4px 12px rgba(25,45,60,.035)}.ced-indicator h4{font-size:13px;margin:0 0 10px;color:#234e61}.ced-indicator ul{list-style:none;margin:0;padding:0}.ced-indicator li{font-size:11px;color:#61717f;padding:6px 0;border-top:1px solid #f1f4f5}.ced-indicator li:before{content:'•';color:var(--teal);padding-right:7px}.ced-empty{padding:30px;text-align:center;color:var(--muted)}.ced-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:12px 0}.ced-toolbar input,.ced-toolbar select{height:34px;border:1px solid var(--line);border-radius:8px;padding:0 10px;background:white;color:var(--ink);min-width:160px}.ced-link-btn{border:0;background:transparent;color:var(--teal);font-weight:600;font-size:11px;padding:4px;cursor:pointer}.ced-chart svg rect{transition:opacity .15s}.ced-chart svg rect:hover{opacity:.72}
			@media(max-width:900px){.ced-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.ced-two{grid-template-columns:1fr}.ced-indicators{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.ced{padding-left:0;padding-right:0}.ced-head{display:block;padding:18px}.ced-head-mark{align-items:flex-start}.ced-head-icon{display:none}.ced-period{display:inline-block;margin-top:12px}.ced-tabs{width:100%;overflow:auto}.ced-tab{white-space:nowrap;flex:1;padding:9px 8px}.ced-indicators{grid-template-columns:1fr}.ced-kpi-value{font-size:20px}.ced-grid{gap:8px}.ced-card{padding:13px}.ced-kpi-label{font-size:11px}}
		`).appendTo('head');
	}

	render_shell() {
		$(this.page.body).html(`<div class="ced"><div class="ced-head"><div class="ced-head-mark"><div class="ced-head-icon"><i class="fa fa-building"></i></div><div><h2>${__('Construction performance')}</h2><p>${__('A clear view of financial health, project delivery and operational exposure')}</p></div></div><span class="ced-period"></span></div><div class="ced-tabs"><button class="ced-tab" data-tab="overview"><i class="fa fa-th-large"></i> ${__('Overview')}</button><button class="ced-tab" data-tab="projects"><i class="fa fa-building-o"></i> ${__('Projects')}</button><button class="ced-tab" data-tab="operations"><i class="fa fa-line-chart"></i> ${__('Cash & Operations')}</button></div><div class="ced-content"><div class="ced-empty">${__('Loading dashboard…')}</div></div></div>`);
		$(this.page.body).on('click', '.ced-tab', e => { this.tab = $(e.currentTarget).data('tab'); this.render(); });
		$(this.page.body).on('input', '#ced-project-search', e => { this.project_search = $(e.currentTarget).val().toLowerCase(); this.update_project_rows(); });
		$(this.page.body).on('change', '#ced-project-status', e => { this.project_status = $(e.currentTarget).val(); this.update_project_rows(); });
		$(this.page.body).on('click', '.ced-project-link', e => frappe.set_route('Form', 'Project', $(e.currentTarget).data('name')));
		$(this.page.body).on('click', '.ced-list-link', e => frappe.set_route('List', $(e.currentTarget).data('doctype')));
		$(this.page.body).on('click', '.ced-view-all', () => { this.tab = 'projects'; this.render(); });
	}

	load() {
		const company = this.page.fields_dict.company.get_value();
		if (!company) { $(this.page.body).find('.ced-content').html(`<div class="ced-empty">${__('Select a company to view dashboard data.')}</div>`); return; }
		const request_id = ++this.request_id;
		$(this.page.body).find('.ced-content').html(`<div class="ced-empty">${__('Loading dashboard…')}</div>`);
		frappe.call({ method: this.method, args: { company, from_date: this.page.fields_dict.from_date.get_value(), to_date: this.page.fields_dict.to_date.get_value() } }).then(r => { if (request_id !== this.request_id) return; this.data = r.message; this.render(); }).catch(() => { if (request_id === this.request_id) $(this.page.body).find('.ced-content').html(`<div class="ced-empty">${__('Could not load dashboard data. Please refresh.')}</div>`); });
	}

	render() {
		if (!this.data) return;
		$(this.page.body).find('.ced-tab').removeClass('active').filter(`[data-tab="${this.tab}"]`).addClass('active');
		const from = this.page.fields_dict.from_date.get_value(), to = this.page.fields_dict.to_date.get_value();
		$(this.page.body).find('.ced-period').text(`${this.data.company} · ${from} — ${to}`);
		const content = this.tab === 'projects' ? this.projects_view() : this.tab === 'operations' ? this.operations_view() : this.overview_view();
		$(this.page.body).find('.ced-content').html(content);
		if (this.tab === 'overview') this.draw_trend();
		if (this.tab === 'projects') this.update_project_rows();
	}

	money(value) { return `${this.data.currency || ''} ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`.trim(); }
	metric(label, value, note, color='') {
		const icons = { Revenue: 'fa-arrow-up', 'Gross profit': 'fa-bar-chart', 'Net profit': 'fa-line-chart', 'Bank balance': 'fa-university', 'Working capital': 'fa-exchange', 'Active projects': 'fa-building', 'Contract value': 'fa-file-text-o', 'Portfolio contract value': 'fa-file-text-o', 'Remaining backlog': 'fa-hourglass-half', 'Delayed / at-risk': 'fa-exclamation-triangle', Receivables: 'fa-download', Payables: 'fa-upload' };
		const icon = icons[label] || 'fa-pie-chart';
		return `<div class="ced-card ced-kpi ced-kpi-accent ${color}"><div class="ced-kpi-top"><div class="ced-kpi-label">${label}</div><span class="ced-kpi-icon"><i class="fa ${icon}"></i></span></div><div class="ced-kpi-value">${value}</div><div class="ced-kpi-note">${note || '&nbsp;'}</div></div>`;
	}

	overview_view() {
		const m = this.data.metrics;
		return `<div class="ced-grid">
			${this.metric(__('Revenue'), this.money(m.revenue), __('Selected period'))}${this.metric(__('Gross profit'), this.money(m.gross_profit), __('Revenue less direct project costs'), 'blue')}${this.metric(__('Net profit'), this.money(m.net_profit), `${Number(m.margin || 0).toFixed(1)}% ${__('net margin')}`, m.net_profit < 0 ? 'red' : '')}${this.metric(__('Bank balance'), this.money(m.bank_balance), __('Current ledger balance'), 'gold')}
			${this.metric(__('Working capital'), this.money(m.working_capital), __('Cash + receivables − payables'), 'blue')}${this.metric(__('Active projects'), m.active_projects, `${m.delayed_projects} ${__('delayed')}`, m.delayed_projects ? 'red' : '')}${this.metric(__('Contract value'), this.money(m.contract_value), __('Active project portfolio'))}${this.metric(__('Remaining backlog'), this.money(m.backlog), `${m.loss_projects} ${__('at-risk projects')}`, m.loss_projects ? 'red' : '')}
		</div><div class="ced-two"><div class="ced-card"><h3 class="ced-section-title"><i class="fa fa-bar-chart" style="color:#087f78;margin-right:7px"></i>${__('Monthly financial trend')}</h3><div class="ced-subtitle">${__('Revenue compared with costs')}</div><div class="ced-chart" id="ced-trend"></div><div class="ced-legend"><span><i class="ced-dot" style="background:#087f78"></i>${__('Revenue')}</span><span><i class="ced-dot" style="background:#e09a70"></i>${__('Costs')}</span></div></div><div class="ced-card"><h3 class="ced-section-title"><i class="fa fa-bell-o" style="color:#be8427;margin-right:7px"></i>${__('Management alerts')}</h3><div class="ced-subtitle">${__('Items that may need attention')}</div>${this.alerts_html()}</div></div><div class="ced-card" style="margin-top:14px"><div style="display:flex;justify-content:space-between;align-items:start"><div><h3 class="ced-section-title">${__('Project performance')}</h3><div class="ced-subtitle">${__('Live project progress, cost and forecast margin')}</div></div><button class="ced-link-btn ced-view-all">${__('View all projects')} <i class="fa fa-arrow-right"></i></button></div>${this.project_table(6)}</div>`;
	}

	alerts_html() {
		const alerts = this.data.alerts || [];
		if (!alerts.length) return `<div class="ced-empty">${__('No priority alerts for this period.')}</div>`;
		return alerts.map(a => `<div class="ced-alert"><span class="ced-alert-label"><i class="ced-alert-icon fa ${a.level === 'critical' ? 'fa-exclamation' : 'fa-info'}"></i>${frappe.utils.escape_html(a.label)}</span><span class="ced-pill ${a.level === 'critical' ? 'critical' : a.level === 'medium' ? 'medium' : ''}">${frappe.utils.escape_html(String(a.value))}</span></div>`).join('');
	}

	project_table(limit, show_filters=false) {
		let projects = this.data.projects || [];
		if (limit) projects = projects.slice(0, limit);
		if (!projects.length) return `<div class="ced-empty">${__('No projects found for this company.')}</div>`;
		const toolbar = show_filters ? `<div class="ced-toolbar"><input id="ced-project-search" type="search" placeholder="${__('Search projects…')}" value="${frappe.utils.escape_html(this.project_search)}"><select id="ced-project-status"><option value="all">${__('All projects')}</option><option value="delayed" ${this.project_status === 'delayed' ? 'selected' : ''}>${__('Delayed')}</option><option value="on-track" ${this.project_status === 'on-track' ? 'selected' : ''}>${__('On schedule')}</option></select><span class="ced-kpi-note">${projects.length} ${__('projects')}</span></div>` : '';
		return `${toolbar}<div class="ced-table-wrap"><table class="ced-table"><thead><tr><th>${__('Project')}</th><th>${__('Contract value')}</th><th>${__('Progress')}</th><th>${__('Actual cost')}</th><th>${__('Forecast margin')}</th><th>${__('Schedule')}</th></tr></thead><tbody>${projects.map(p => {
			const margin = p.contract_value ? ((p.contract_value - p.actual_cost) / p.contract_value * 100) : 0;
			const status = p.delayed ? 'delayed' : 'on-track';
			return `<tr data-status="${status}" data-search="${frappe.utils.escape_html((p.project + ' ' + p.status).toLowerCase())}"><td><a class="ced-project-name ced-project-link" data-name="${frappe.utils.escape_html(p.name)}">${frappe.utils.escape_html(p.project)} <i class="fa fa-external-link" style="font-size:9px;opacity:.55"></i></a></td><td>${this.money(p.contract_value)}</td><td><span class="ced-progress"><i style="width:${Math.max(0, Math.min(100, p.progress))}%"></i></span>${Math.round(p.progress)}%</td><td>${this.money(p.actual_cost)}</td><td class="${margin < 0 ? 'ced-negative' : 'ced-positive'}">${margin.toFixed(1)}%</td><td>${p.delayed ? `<span class="ced-pill critical">${__('Delayed')}</span>` : frappe.utils.escape_html(p.end_date || p.status)}</td></tr>`;
		}).join('')}</tbody></table></div>`;
	}

	update_project_rows() {
		$(this.page.body).find('.ced-table tbody tr').each((_, row) => {
			const $row = $(row);
			const search_match = !this.project_search || ($row.data('search') || '').includes(this.project_search);
			const status_match = this.project_status === 'all' || $row.data('status') === this.project_status;
			$row.toggle(search_match && status_match);
		});
	}

	projects_view() {
		const m = this.data.metrics;
		return `<div class="ced-grid">${this.metric(__('Active projects'), m.active_projects, __('In delivery'))}${this.metric(__('Portfolio contract value'), this.money(m.contract_value), __('Active projects'), 'blue')}${this.metric(__('Remaining backlog'), this.money(m.backlog), __('Uncompleted contract value'), 'gold')}${this.metric(__('Delayed / at-risk'), `${m.delayed_projects} / ${m.loss_projects}`, __('Schedule delay / negative forecast'), m.delayed_projects || m.loss_projects ? 'red' : '')}</div><div class="ced-card" style="margin-top:14px"><h3 class="ced-section-title">${__('Individual project performance')}</h3><div class="ced-subtitle">${__('Contract · progress · actual cost · forecast margin · delay')}</div>${this.project_table(null, true)}</div>`;
	}

	operations_view() {
		const m = this.data.metrics;
		const groups = [
			[__('Cash flow & liquidity'), [__('Available bank balance'), __('Cash flow forecast — 30 / 60 / 90 days'), __('Upcoming supplier payments'), __('Expected customer collections'), __('Salary obligations'), __('Loans & credit facilities'), __('Working capital')]],
			[__('Collections & contractual exposure'), [__('Receivables'), __('Payables'), __('Retention receivable / payable'), __('Unbilled work'), __('Submitted certificates'), __('Variation orders'), __('Guarantees & bonds')]],
			[__('Expense & cost control'), [__('Manpower'), __('Materials'), __('Subcontractors'), __('Machinery & equipment'), __('Transportation'), __('Maintenance'), __('Administration & finance'), __('Accommodation'), __('Budget vs actual variance')]],
			[__('Procurement & future revenue'), [__('Open purchase orders'), __('Committed procurement'), __('Pending deliveries'), __('Inventory & wastage'), __('Supplier balances'), __('Tender pipeline'), __('Secured revenue & backlog'), __('Forecast annual revenue')]],
		];
		return `<div class="ced-grid">${this.metric(__('Bank balance'), this.money(m.bank_balance), __('Current bank ledger balance'), 'blue')}${this.metric(__('Receivables'), this.money(m.receivables), __('Open customer invoices'), 'gold')}${this.metric(__('Payables'), this.money(m.payables), __('Open supplier invoices'), 'red')}${this.metric(__('Working capital'), this.money(m.working_capital), __('Cash + receivables − payables'))}</div><div class="ced-card" style="margin-top:14px"><h3 class="ced-section-title">${__('Quick access')}</h3><div class="ced-subtitle">${__('Open the underlying ERP records')}</div><div class="ced-toolbar"><button class="btn btn-default ced-list-link" data-doctype="Sales Invoice"><i class="fa fa-arrow-circle-down"></i> ${__('Sales invoices')}</button><button class="btn btn-default ced-list-link" data-doctype="Purchase Invoice"><i class="fa fa-arrow-circle-up"></i> ${__('Purchase invoices')}</button><button class="btn btn-default ced-list-link" data-doctype="Purchase Order"><i class="fa fa-shopping-cart"></i> ${__('Purchase orders')}</button><button class="btn btn-default ced-list-link" data-doctype="Project"><i class="fa fa-building"></i> ${__('Projects')}</button></div></div><div class="ced-indicators">${groups.map(g => `<section class="ced-indicator"><h4>${g[0]}</h4><ul>${g[1].map(x => `<li>${x}</li>`).join('')}</ul></section>`).join('')}</div><div class="ced-card" style="margin-top:14px"><h3 class="ced-section-title">${__('Expense categories to monitor')}</h3><div class="ced-subtitle">${__('Track actual, budget, variance and share of revenue by project')}</div><div class="ced-table-wrap"><table class="ced-table"><thead><tr><th>${__('Category')}</th><th>${__('Required breakdown')}</th></tr></thead><tbody><tr><td>${__('Manpower')}</td><td>${__('Direct labour and administrative staff')}</td></tr><tr><td>${__('Materials')}</td><td>${__('Project and material category')}</td></tr><tr><td>${__('Subcontractors')}</td><td>${__('Project and contractor')}</td></tr><tr><td>${__('Machinery')}</td><td>${__('Owned and rented equipment')}</td></tr><tr><td>${__('Transportation')}</td><td>${__('Vehicles, fuel and logistics')}</td></tr><tr><td>${__('Maintenance')}</td><td>${__('Equipment and vehicle repairs')}</td></tr><tr><td>${__('Administration / Finance / Accommodation / Other')}</td><td>${__('Company overhead, banking and miscellaneous expenses')}</td></tr></tbody></table></div></div>`;
	}

	draw_trend() {
		const root = $(this.page.body).find('#ced-trend');
		const rows = this.data.trend || [];
		if (!rows.length) { root.html(`<div class="ced-empty">${__('No trend data available.')}</div>`); return; }
		const max = Math.max(1, ...rows.flatMap(r => [r.revenue, r.cost]));
		const w = 620, h = 210, base = 174, bw = 22, gap = 70;
		const grid = [0, 1, 2, 3].map(i => `<line x1="30" y1="${20+i*50}" x2="610" y2="${20+i*50}" stroke="#edf1f3"/>`).join('');
		const bars = rows.map((r, i) => { const x=55+i*gap, rh=Math.max(2,r.revenue/max*145), ch=Math.max(2,r.cost/max*145); return `<rect x="${x}" y="${base-rh}" width="${bw}" height="${rh}" rx="4" fill="#087f78"><title>${r.label} · ${__('Revenue')}: ${this.money(r.revenue)}</title></rect><rect x="${x+bw+5}" y="${base-ch}" width="${bw}" height="${ch}" rx="4" fill="#e09a70"><title>${r.label} · ${__('Costs')}: ${this.money(r.cost)}</title></rect><text x="${x+24}" y="198" text-anchor="middle" fill="#718096" font-size="11">${r.label}</text>`; }).join('');
		root.html(`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Monthly revenue and costs">${grid}${bars}</svg>`);
	}

	export_projects() {
		const rows = (this.data && this.data.projects) || [];
		if (!rows.length) { frappe.msgprint(__('No projects to export.')); return; }
		frappe.tools.downloadify(rows.map(p => ({ Project: p.project, Status: p.status, 'Contract Value': p.contract_value, Progress: p.progress, 'Actual Cost': p.actual_cost, Delayed: p.delayed ? 'Yes' : 'No' })), null, 'construction_project_performance');
	}
}
