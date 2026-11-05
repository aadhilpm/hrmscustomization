frappe.pages['sales-data'].on_page_load = function(wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Sales Dashboard',
		single_column: true
	});

	let apex_charts_promise;
	function load_apexcharts() {
		if (window.ApexCharts) return Promise.resolve();
		if (!apex_charts_promise) {
			apex_charts_promise = new Promise((resolve, reject) => {
				const script = document.createElement('script');
				script.src = 'https://cdn.jsdelivr.net/npm/apexcharts';
				script.onload = resolve;
				script.onerror = () => reject(new Error('Could not load ApexCharts.'));
				document.head.appendChild(script);
			});
		}
		return apex_charts_promise;
	}



	frappe.dom.set_style(`
		.sd-wrap { padding: 15px 20px; }
		.sd-filter-bar {
			display: flex;
			align-items: flex-end;
			gap: 1rem;
			flex-wrap: wrap;
			margin-bottom: 1.25rem;
			padding: 1rem 1.25rem;
			background: var(--card-bg);
			border: 1px solid var(--border-color);
			border-radius: 8px;
		}
		.sd-filter-item {
			display: flex;
			flex-direction: column;
			gap: 4px;
		}
		.sd-filter-item label {
			font-size: 11px;
			font-weight: 600;
			color: var(--text-muted);
			text-transform: uppercase;
			letter-spacing: 0.06em;
		}
		.sd-filter-item input[type="date"] {
			font-size: 13px;
			padding: 5px 10px;
			border: 1px solid var(--border-color);
			border-radius: 6px;
			background: var(--control-bg);
			color: var(--text-color);
			outline: none;
			height: 32px;
			width: 160px;
		}
		.sd-filter-item input[type="date"]:focus {
			border-color: #2563eb;
			box-shadow: 0 0 0 2px rgba(37,99,235,0.15);
		}
		.sd-link-wrap { width: 170px; }
		.sd-link-wrap .form-group { margin-bottom: 0; }
		.sd-link-wrap .frappe-control { margin-bottom: 0; }
		.sd-link-wrap .form-control,
		.sd-link-wrap input.input-with-feedback {
			height: 32px !important;
			font-size: 13px !important;
			padding: 4px 10px !important;
		}
		.sd-link-wrap .link-btn { top: 4px !important; }
		.sd-apply-btn {
			padding: 0 20px;
			height: 32px;
			font-size: 13px;
			font-weight: 600;
			background: #1e3a5f;
			color: #fff;
			border: none;
			border-radius: 6px;
			cursor: pointer;
			transition: background .15s;
			align-self: flex-end;
			margin-left: auto;
		}
		.sd-apply-btn:hover { background: #2d5a8e; }
		.sd-clear-btn {
			padding: 0 14px;
			height: 32px;
			font-size: 13px;
			font-weight: 500;
			background: var(--control-bg);
			color: var(--text-muted);
			border: 1px solid var(--border-color);
			border-radius: 6px;
			cursor: pointer;
			align-self: flex-end;
		}
		.sd-clear-btn:hover { background: var(--border-color); }
	`);

	// ── Price page wali SAME trick: seedha .page-content mein inject ──
	const $content = $(wrapper).find('.page-content');
	$content.html(`
		<div class="sd-wrap">

			<!-- FILTER BAR -->
			<div class="sd-filter-bar">
				<div class="sd-filter-item">
					<label>From Date</label>
					<input type="date" id="sd-from-date" />
				</div>
				<div class="sd-filter-item">
					<label>To Date</label>
					<input type="date" id="sd-to-date" />
				</div>
				<div class="sd-filter-item">
					<label>Company</label>
					<div class="sd-link-wrap" id="wrap-company"></div>
				</div>
				<div class="sd-filter-item">
					<label>Customer</label>
					<div class="sd-link-wrap" id="wrap-customer"></div>
				</div>
				<div class="sd-filter-item">
					<label>Customer Group</label>
					<div class="sd-link-wrap" id="wrap-customer-group"></div>
				</div>
				<div class="sd-filter-item">
					<label>Item</label>
					<div class="sd-link-wrap" id="wrap-item"></div>
				</div>
				<div class="sd-filter-item">
					<label>Item Group</label>
					<div class="sd-link-wrap" id="wrap-item-group"></div>
				</div>
				<button class="sd-clear-btn" id="sd-clear-btn">Clear</button>
				<button class="sd-apply-btn" id="sd-apply-btn">&#x21bb; Refresh</button>
			</div>

			<!-- BADGES -->
			<div style="display:flex;margin-bottom:14px;border:1px solid #d0d0d0;border-radius:5px;overflow:hidden;">
				<div style="flex:1;padding:10px 14px;background:#dbeeff;border-right:1px solid #d0d0d0;text-align:center;">
					<div style="font-size:11px;font-weight:700;color:#1565C0;margin-bottom:4px;">Item Count</div>
					<div id="b-item-count" style="font-size:24px;font-weight:700;color:#1565C0;">0</div>
				</div>
				<div style="flex:1;padding:10px 14px;background:#d9f5e5;border-right:1px solid #d0d0d0;text-align:center;">
					<div style="font-size:11px;font-weight:700;color:#1b5e20;margin-bottom:4px;">Item Groups</div>
					<div id="b-item-groups" style="font-size:24px;font-weight:700;color:#1b5e20;">0</div>
				</div>
				<div style="flex:1;padding:10px 14px;background:#fde8e8;border-right:1px solid #d0d0d0;text-align:center;">
					<div style="font-size:11px;font-weight:700;color:#b71c1c;margin-bottom:4px;">Customer Count</div>
					<div id="b-customer-count" style="font-size:24px;font-weight:700;color:#b71c1c;">0</div>
				</div>
				<div style="flex:1;padding:10px 14px;background:#fff8e1;border-right:1px solid #d0d0d0;text-align:center;">
					<div style="font-size:11px;font-weight:700;color:#e65100;margin-bottom:4px;">Customer Groups</div>
					<div id="b-customer-group" style="font-size:24px;font-weight:700;color:#e65100;">0</div>
				</div>
				<div style="flex:1;padding:10px 14px;background:#fce4ec;text-align:center;">
					<div style="font-size:11px;font-weight:700;color:#880e4f;margin-bottom:4px;">Invoice Count</div>
					<div id="b-invoice-count" style="font-size:24px;font-weight:700;color:#880e4f;">0</div>
				</div>
			</div>

			<!-- KPI CARDS -->
			<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:18px;">
				<div style="flex:1;background:#1a3a5c;border-radius:5px;padding:14px 16px;text-align:center;">
					<div style="font-size:11px;color:#90caf9;font-weight:600;margin-bottom:6px;">Total Quantity</div>
					<div id="kpi-qty" style="font-size:26px;font-weight:700;color:#fff;">0</div>
				</div>
				<div style="flex:1;background:#c8e6c9;border-radius:5px;padding:14px 16px;text-align:center;">
					<div style="font-size:11px;color:#2e7d32;font-weight:600;margin-bottom:6px;">Sales Amount</div>
					<div id="kpi-amount" style="font-size:26px;font-weight:700;color:#1b5e20;">0</div>
				</div>
				<div style="flex:1;background:#ffcdd2;border-radius:5px;padding:14px 16px;text-align:center;">
					<div style="font-size:11px;color:#c62828;font-weight:600;margin-bottom:6px;">Total Cost</div>
					<div id="kpi-cost" style="font-size:26px;font-weight:700;color:#b71c1c;">0.00</div>
				</div>
				<div style="flex:1;background:#b3e5fc;border-radius:5px;padding:14px 16px;text-align:center;">
					<div style="font-size:11px;color:#01579b;font-weight:600;margin-bottom:6px;">Sales Margin</div>
					<div id="kpi-margin" style="font-size:26px;font-weight:700;color:#01579b;">0.00</div>
				</div>
				<div style="flex:1;background:#c8e6c9;border-radius:5px;padding:14px 16px;text-align:center;">
					<div style="font-size:11px;color:#2e7d32;font-weight:600;margin-bottom:6px;">Gross Margin %</div>
					<div id="kpi-margin-pct" style="font-size:26px;font-weight:700;color:#1b5e20;">0%</div>
				</div>
				<div style="flex:1;background:#ede7f6;border-radius:5px;padding:14px 16px;text-align:center;">
					<div style="font-size:11px;color:#512da8;font-weight:600;margin-bottom:6px;">Product ROI</div>
					<div id="kpi-roi" style="font-size:26px;font-weight:700;color:#4527a0;">0%</div>
				</div>
			</div>

			<!-- FILTERED SALES CHARTS -->
			<div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:20px;">
				<div style="flex:1 1 45%;min-width:420px;background:#fff;padding:18px;border:1px solid #e2e8f0;border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,0.08);">
					<div style="font-size:14px;font-weight:700;color:#1e293b;margin-bottom:12px;">Sales by Item Group</div>
					<div id="chart-filtered-item-group" style="min-height:300px;"></div>
				</div>
				<div style="flex:1 1 45%;min-width:420px;background:#fff;padding:18px;border:1px solid #e2e8f0;border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,0.08);">
					<div style="font-size:14px;font-weight:700;color:#1e293b;margin-bottom:12px;">Sales vs Cost of Sales</div>
					<div id="chart-filtered-sales-cost" style="min-height:300px;"></div>
				</div>
			</div>
			<div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:20px;">
				<div style="flex:1 1 45%;min-width:420px;background:#fff;padding:18px;border:1px solid #e2e8f0;border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,0.08);">
					<div style="font-size:14px;font-weight:700;color:#1e293b;margin-bottom:12px;">ROI by Item Group</div>
					<div id="chart-filtered-roi" style="min-height:300px;"></div>
				</div>
				<div style="flex:1 1 45%;min-width:420px;background:#fff;padding:18px;border:1px solid #e2e8f0;border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,0.08);">
					<div style="font-size:14px;font-weight:700;color:#1e293b;margin-bottom:12px;">Financial Ratios</div>
					<div style="overflow-x:auto;">
						<table style="width:100%;border-collapse:collapse;font-size:13px;">
							<thead><tr style="background:#f8fafc;">
								<th style="padding:9px 10px;text-align:left;border-bottom:1px solid #e2e8f0;">Financial Ratio</th>
								<th style="padding:9px 10px;text-align:right;border-bottom:1px solid #e2e8f0;">Result</th>
							</tr></thead>
							<tbody id="financial-ratios-tbody"></tbody>
						</table>
					</div>
				</div>
			</div>

			<!-- TOP CUSTOMERS + TOP ITEMS -->
			<div style="display:flex;gap:16px;margin-bottom:20px;">
				<div style="flex:1;">
					<div style="font-size:13px;font-weight:700;color:#333;padding:8px 12px;background:#eee;border-radius:5px 5px 0 0;border:1px solid #ddd;border-bottom:none;">Top Five Customers</div>
					<table style="width:100%;border-collapse:collapse;font-size:12px;border:1px solid #ddd;">
						<thead><tr style="background:#f9f9f9;">
							<th style="padding:6px 10px;text-align:left;">Customer</th>
							<th style="padding:6px 10px;text-align:left;">Customer Name</th>
							<th style="padding:6px 10px;text-align:right;">Amount</th>
						</tr></thead>
						<tbody id="top-customers-tbody"></tbody>
					</table>
				</div>
				<div style="flex:1;">
					<div style="font-size:13px;font-weight:700;color:#333;padding:8px 12px;background:#eee;border-radius:5px 5px 0 0;border:1px solid #ddd;border-bottom:none;">Top Ten Items</div>
					<table style="width:100%;border-collapse:collapse;font-size:12px;border:1px solid #ddd;">
						<thead><tr style="background:#f9f9f9;">
							<th style="padding:6px 10px;text-align:left;">Item Name</th>
							<th style="padding:6px 10px;text-align:right;">Qty</th>
							<th style="padding:6px 10px;text-align:right;">Amount</th>
						</tr></thead>
						<tbody id="top-items-tbody"></tbody>
					</table>
				</div>
			</div>

			<!-- SALES TABLE -->
			<div style="margin-bottom:20px;">
				<div style="background:#2c4a72;color:#fff;padding:10px 14px;font-weight:600;font-size:14px;text-align:center;border-radius:5px 5px 0 0;">Sales Data</div>
				<div style="overflow-x:auto;border:1px solid #d0d0d0;border-top:none;border-radius:0 0 5px 5px;">
					<table style="width:100%;border-collapse:collapse;font-size:12px;min-width:1200px;">
						<thead>
							<tr style="background:#f5f5f5;border-bottom:2px solid #ddd;">
								<th style="padding:8px 10px;text-align:left;">Invoice No</th>
								<th style="padding:8px 10px;text-align:left;">Customer</th>
								<th style="padding:8px 10px;text-align:left;">Customer Name</th>
								<th style="padding:8px 10px;text-align:left;">Item Code</th>
								<th style="padding:8px 10px;text-align:left;">Item Name</th>
								<th style="padding:8px 10px;text-align:left;">Item Group</th>
								<th style="padding:8px 10px;text-align:right;">Quantity</th>
								<th style="padding:8px 10px;text-align:right;">Rate</th>
								<th style="padding:8px 10px;text-align:right;">Amount</th>
								<th style="padding:8px 10px;text-align:right;">Cost Rate</th>
								<th style="padding:8px 10px;text-align:right;">Cost</th>
								<th style="padding:8px 10px;text-align:right;">Margin</th>
								<th style="padding:8px 10px;text-align:right;">Margin %</th>
							</tr>
						</thead>
						<tbody id="sales-tbody"></tbody>
					</table>
				</div>
			</div>

			<!-- CHARTS -->
			<div style="display:flex;gap:16px;">
				<div style="flex:1;">
					<div style="font-size:13px;font-weight:700;color:#333;padding:8px 12px;background:#eee;border-radius:5px 5px 0 0;border:1px solid #ddd;border-bottom:none;">Sales by Customer Group</div>
					<div id="chart-cg" style="border:1px solid #ddd;border-top:none;border-radius:0 0 5px 5px;padding:10px;min-height:240px;"></div>
				</div>
				<div style="flex:1;">
					<div style="font-size:13px;font-weight:700;color:#333;padding:8px 12px;background:#eee;border-radius:5px 5px 0 0;border:1px solid #ddd;border-bottom:none;">Sales by Item Group</div>
					<div id="chart-ig" style="border:1px solid #ddd;border-top:none;border-radius:0 0 5px 5px;padding:10px;min-height:240px;"></div>
				</div>
			</div>

		</div>
	`);

	function set_default_dates() {
		const today = frappe.datetime.get_today();
		$('#sd-from-date').val(`${today.slice(0, 4)}-01-01`);
		$('#sd-to-date').val(today);
	}
	set_default_dates();

	// ── Frappe Link Controls — price page se liya yehi exact idea ────
	function make_link(wrapper_id, doctype, placeholder) {
		const ctrl = frappe.ui.form.make_control({
			parent: $(`#${wrapper_id}`),
			df: {
				fieldtype:   'Link',
				fieldname:   wrapper_id,
				options:     doctype,
				placeholder: placeholder || ('Select ' + doctype),
				label:       '',
			},
			render_input: true,
			only_input:   true,
		});
		ctrl.refresh();
		return ctrl;
	}

	const customer_ctrl       = make_link('wrap-customer',       'Customer',       'Search Customer...');
	const customer_group_ctrl = make_link('wrap-customer-group', 'Customer Group', 'Search Group...');
	const item_ctrl           = make_link('wrap-item',           'Item',           'Search Item...');
	const item_group_ctrl     = make_link('wrap-item-group',     'Item Group',     'Search Item Group...');
	const company_ctrl        = make_link('wrap-company',        'Company',        'Select Company...');
	company_ctrl.set_value(
		frappe.defaults.get_user_default('Company') ||
		frappe.defaults.get_user_default('company') ||
		frappe.defaults.get_default('company') ||
		''
	);
	const from_date_ctrl     = $('#sd-from-date');
	const to_date_ctrl       = $('#sd-to-date');

	// Link change hone par auto refresh
	[company_ctrl, customer_ctrl, customer_group_ctrl, item_ctrl, item_group_ctrl].forEach(ctrl => {
		ctrl.df.onchange = () => view.load_data();
	});

	// ── Button Events ─────────────────────────────────────────────────
	$('#sd-apply-btn').on('click',               () => view.load_data());
	$('#sd-from-date, #sd-to-date').on('change', () => view.load_data());
	$('#sd-clear-btn').on('click', () => {
		set_default_dates();
		customer_ctrl.set_value('');
		customer_group_ctrl.set_value('');
		item_ctrl.set_value('');
		item_group_ctrl.set_value('');
		company_ctrl.set_value(
			frappe.defaults.get_user_default('Company') ||
			frappe.defaults.get_user_default('company') ||
			frappe.defaults.get_default('company') ||
			''
		);
		view.load_data();
	});

	// ── View ──────────────────────────────────────────────────────────
	const view = {
		data: [],
		financial_ratios: null,
		financial_ratios_error: null,

		get_filters() {
			return {
				from_date:      $('#sd-from-date').val()        || undefined,
				to_date:        $('#sd-to-date').val()          || undefined,
				company:        company_ctrl.get_value()        || undefined,
				customer:       customer_ctrl.get_value()       || undefined,
				customer_group: customer_group_ctrl.get_value() || undefined,
				item_code:      item_ctrl.get_value()           || undefined,
				item_group:     item_group_ctrl.get_value()     || undefined,
			};
		},

		async load_data() {
			frappe.dom.freeze('Loading...');
			try {
				const filters = this.get_filters();
				try {
					const res = await frappe.call({
						method: 'frappe.desk.query_report.run',
						args: {
							report_name: 'Sales Data',
							filters,
							ignore_prepared_report: 1
						}
					});
					if (!res.message || !Array.isArray(res.message.result)) {
						throw new Error('Sales Data returned an unexpected response.');
					}
					this.data = res.message.result;
				} catch (error) {
					console.error('Sales Data report failed to load', error);
					this.data = [];
					this.financial_ratios = null;
					this.financial_ratios_error = null;
					frappe.msgprint({ title: 'Sales Data Error', message: error.message || 'Could not load sales data.', indicator: 'red' });
					this.render();
					return;
				}

				this.financial_ratios = null;
				this.financial_ratios_error = null;
				if (filters.company) {
					try {
						const ratios_res = await frappe.call({
							method: 'hrmscustomization.hrmscustomization.report.sales_data.sales_data.get_financial_ratios',
							args: {
								company: filters.company,
								from_date: filters.from_date,
								to_date: filters.to_date
							}
						});
						if (!ratios_res.message || !Array.isArray(ratios_res.message.rows)) {
							throw new Error('Financial ratios returned an unexpected response.');
						}
						this.financial_ratios = ratios_res.message;
					} catch (error) {
						console.error('Financial ratios failed to load', error);
						this.financial_ratios_error = error.message || 'Could not load financial ratios.';
					}
				}
				console.log(`✅ ${this.data.length} rows loaded`);
				this.render();
			} catch(e) {
				console.error('Sales Data dashboard failed to render', e);
				frappe.msgprint({ title: 'Sales Data Error', message: e.message || 'Could not load data.', indicator: 'red' });
			} finally {
				frappe.dom.unfreeze();
			}
		},

		render() {
			this.render_badges();
			this.render_kpis();
			this.render_filtered_charts();
			this.render_top_customers();
			this.render_top_items();
			this.render_financial_ratios();
			this.render_table();
			this.render_charts();
		},

		n(val, dec = 0) {
			return (parseFloat(val) || 0).toLocaleString('en', {
				minimumFractionDigits: dec,
				maximumFractionDigits: dec
			});
		},

		calculate_roi(sales, cost) {
			const numeric_sales = Number(sales) || 0;
			const numeric_cost = Number(cost) || 0;
			return numeric_cost ? ((numeric_sales - numeric_cost) / numeric_cost) * 100 : 0;
		},

		render_badges() {
			let d = this.data || [];
			$('#b-item-count').text(new Set(d.map(r => r.item_code).filter(Boolean)).size);
			$('#b-item-groups').text(new Set(d.map(r => r.item_group).filter(Boolean)).size);
			$('#b-customer-count').text(new Set(d.map(r => r.customer).filter(Boolean)).size);
			$('#b-customer-group').text(new Set(d.map(r => r.customer_group).filter(Boolean)).size);
			$('#b-invoice-count').text(new Set(d.map(r => r.invoice).filter(Boolean)).size);
		},

		render_kpis() {
			let d      = this.data || [];
			let qty    = d.reduce((s,r) => s + (Number(r.qty)||0), 0);
			let amount = d.reduce((s,r) => s + (Number(r.amount)||0), 0);
			let cost   = d.reduce((s,r) => s + (Number(r.cost)||0), 0);
			let margin = d.reduce((s,r) => s + (Number(r.margin)||0), 0);
			let pct    = amount ? (margin / amount * 100) : 0;
			let roi    = this.calculate_roi(amount, cost);
			$('#kpi-qty').text(this.n(qty, 0));
			$('#kpi-amount').text(this.n(amount, 0));
			$('#kpi-cost').text(this.n(cost, 2));
			$('#kpi-margin').text(this.n(margin, 2));
			$('#kpi-margin-pct').text(pct.toFixed(1) + '%');
			$('#kpi-roi').text(roi.toFixed(1) + '%');
		},

		render_table() {
			if (!this.data || !this.data.length) {
				$('#sales-tbody').html(`<tr><td colspan="13" style="text-align:center;padding:60px;color:#aaa;">No data found</td></tr>`);
				return;
			}
			$('#sales-tbody').html(this.data.map((r, i) => `
				<tr style="background:${i%2===0?'#fff':'#fafafa'};">
					<td style="padding:6px 10px;"><a href="/app/sales-invoice/${r.invoice}" target="_blank">${r.invoice||''}</a></td>
					<td style="padding:6px 10px;">${r.customer||''}</td>
					<td style="padding:6px 10px;">${r.customer_name||''}</td>
					<td style="padding:6px 10px;">${r.item_code||''}</td>
					<td style="padding:6px 10px;">${r.item_name||''}</td>
					<td style="padding:6px 10px;">${r.item_group||''}</td>
					<td style="padding:6px 10px;text-align:right;">${this.n(r.qty,0)}</td>
					<td style="padding:6px 10px;text-align:right;">${this.n(r.rate,2)}</td>
					<td style="padding:6px 10px;text-align:right;">${this.n(r.amount,2)}</td>
					<td style="padding:6px 10px;text-align:right;">${this.n(r.cost_rate,2)}</td>
					<td style="padding:6px 10px;text-align:right;">${this.n(r.cost,2)}</td>
					<td style="padding:6px 10px;text-align:right;">${this.n(r.margin,2)}</td>
					<td style="padding:6px 10px;text-align:right;">${this.n(r.margin_percent,2)}</td>
				</tr>
			`).join(''));
		},

		render_top_customers() {
			let map = {};
			(this.data || []).forEach(r => {
				if (!r.customer) return;
				if (!map[r.customer]) map[r.customer] = { name: r.customer_name || '', amount: 0 };
				map[r.customer].amount += (r.amount || 0);
			});
			let rows = Object.entries(map).sort((a,b) => b[1].amount - a[1].amount).slice(0,5);
			$('#top-customers-tbody').html(rows.length ? rows.map((e,i) => `
				<tr style="background:${i%2===0?'#fff':'#fafafa'};">
					<td style="padding:6px 10px;">${e[0]}</td>
					<td style="padding:6px 10px;">${e[1].name}</td>
					<td style="padding:6px 10px;text-align:right;">${this.n(e[1].amount,0)}</td>
				</tr>`).join('') : `<tr><td colspan="3" style="text-align:center;padding:30px;color:#aaa;">No data</td></tr>`);
		},

		render_top_items() {
			let map = {};
			(this.data || []).forEach(r => {
				if (!r.item_code) return;
				if (!map[r.item_code]) map[r.item_code] = { name: r.item_name || '', qty: 0, amount: 0 };
				map[r.item_code].qty    += (r.qty||0);
				map[r.item_code].amount += (r.amount||0);
			});
			let rows = Object.entries(map).sort((a,b) => b[1].qty - a[1].qty).slice(0,10);
			$('#top-items-tbody').html(rows.length ? rows.map((e,i) => `
				<tr style="background:${i%2===0?'#fff':'#fafafa'};">
					<td style="padding:6px 10px;">${e[1].name}</td>
					<td style="padding:6px 10px;text-align:right;">${this.n(e[1].qty,0)}</td>
					<td style="padding:6px 10px;text-align:right;">${this.n(e[1].amount,0)}</td>
				</tr>`).join('') : `<tr><td colspan="3" style="text-align:center;padding:30px;color:#aaa;">No data</td></tr>`);
		},

		render_financial_ratios() {
			const rows = (this.financial_ratios && this.financial_ratios.rows) || [];
			const total_sales = (this.data || []).reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
			const total_cost = (this.data || []).reduce((sum, row) => sum + (Number(row.cost) || 0), 0);
			const product_roi = this.calculate_roi(total_sales, total_cost);
			const status_message = this.financial_ratios_error
				? `Unable to load financial ratios: ${frappe.utils.escape_html(this.financial_ratios_error)}`
				: (!rows.length
					? (company_ctrl.get_value()
						? 'No financial ratios available for this period.'
						: 'Select a company to calculate financial ratios.')
					: '');
			const display_rows = [
				...rows,
				{
					label: 'Product ROI',
					value_fmt: `${product_roi.toFixed(2)}%`
				}
			];
			$('#financial-ratios-tbody').html(
				(status_message
					? `<tr><td colspan="3" style="text-align:center;padding:16px;color:#b45309;">${status_message}</td></tr>`
					: '') +
				display_rows.map((row, index) => `
				<tr style="background:${index % 2 === 0 ? '#fff' : '#fafafa'};">
					<td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;">${row.label}</td>
					<td style="padding:9px 10px;text-align:right;border-bottom:1px solid #e2e8f0;font-weight:600;">${row.value_fmt}</td>
				</tr>
				`).join('')
			);
		},

		render_filtered_charts() {
			let groups = {};
			(this.data || []).forEach(r => {
				let group = r.item_group || 'Unknown';
				if (!groups[group]) groups[group] = { sales: 0, cost: 0 };
				groups[group].sales += Number(r.amount) || 0;
				groups[group].cost += Number(r.cost) || 0;
			});

			let labels = Object.keys(groups);
			let sales = labels.map(group => groups[group].sales);
			let costs = labels.map(group => groups[group].cost);
			let roi = labels.map(group => this.calculate_roi(groups[group].sales, groups[group].cost));

			load_apexcharts().then(() => {
				this.filtered_chart_instances = this.filtered_chart_instances || [];
				this.filtered_chart_instances.forEach(chart => chart.destroy());
				this.filtered_chart_instances = [];

				const selectors = [
					'#chart-filtered-item-group',
					'#chart-filtered-sales-cost',
					'#chart-filtered-roi'
				];
				selectors.forEach(selector => $(selector).empty());

				if (!labels.length) {
					selectors.forEach(selector => {
						$(selector).html('<p style="text-align:center;color:#94a3b8;padding:100px 0;">No data</p>');
					});
					return;
				}

				const money = value => Number(value).toLocaleString('en', {
					minimumFractionDigits: 0,
					maximumFractionDigits: 0
				});
				const charts = [
					[
						'#chart-filtered-item-group',
						{
							series: sales,
							labels,
							chart: { type: 'donut', height: 300 },
							colors: ['#1689f8', '#00a878', '#d18b00', '#f0445e', '#8265d4', '#10a3d8', '#58b368'],
							stroke: { width: 1, colors: ['#fff'] },
							plotOptions: {
								pie: {
									donut: {
										size: '62%',
										labels: {
											show: true,
											total: {
												show: true,
												label: 'Total Sales',
												color: '#64748b',
												formatter: chart => money(chart.globals.seriesTotals.reduce((sum, value) => sum + value, 0))
											}
										}
									}
								}
							},
							legend: {
								position: 'left',
								fontSize: '12px',
								itemMargin: { vertical: 4 },
								formatter: (label, options) => {
									const value = options.w.globals.series[options.seriesIndex];
									const total = options.w.globals.seriesTotals.reduce((sum, amount) => sum + amount, 0);
									const percent = total ? (value / total * 100).toFixed(1) : '0.0';
									return `${label} - ${money(value)} (${percent}%)`;
								}
							},
							dataLabels: { enabled: false },
							tooltip: { y: { formatter: value => money(value) } }
						}
					],
					[
						'#chart-filtered-sales-cost',
						{
							series: [
								{ name: 'Sales', data: sales },
								{ name: 'Cost of Sales', data: costs }
							],
							chart: { type: 'line', height: 300, toolbar: { show: false } },
							colors: ['#2563eb', '#c084fc'],
							stroke: { curve: 'smooth', width: 3 },
							markers: { size: 0, hover: { size: 5 } },
							xaxis: { categories: labels, labels: { rotate: -45, style: { fontSize: '10px' } } },
							yaxis: { labels: { formatter: value => money(value) } },
							legend: { position: 'bottom', horizontalAlign: 'left', fontSize: '13px', fontWeight: 600 },
							dataLabels: { enabled: false },
							tooltip: { y: { formatter: value => money(value) } }
						}
					],
					[
						'#chart-filtered-roi',
						{
							series: roi,
							labels,
							chart: { type: 'donut', height: 300 },
							colors: ['#1689f8', '#00a878', '#d18b00', '#f0445e', '#8265d4', '#10a3d8', '#58b368'],
							stroke: { width: 1, colors: ['#fff'] },
							plotOptions: {
								pie: {
									donut: {
										size: '62%',
										labels: {
											show: true,
											total: {
												show: true,
												label: 'Overall ROI',
												color: '#64748b',
												formatter: chart => {
													const total_sales = sales.reduce((sum, value) => sum + value, 0);
													const total_cost = costs.reduce((sum, value) => sum + value, 0);
													return `${this.calculate_roi(total_sales, total_cost).toFixed(1)}%`;
												}
											}
										}
									}
								}
							},
							legend: {
								position: 'left',
								fontSize: '12px',
								itemMargin: { vertical: 4 },
								formatter: (label, options) => `${label} - ${roi[options.seriesIndex].toFixed(1)}%`
							},
							dataLabels: { enabled: false },
							tooltip: { y: { formatter: value => `${value.toFixed(2)}%` } }
						}
					]
				];
				charts.forEach(([selector, options]) => {
					const chart = new ApexCharts(document.querySelector(selector), options);
					this.filtered_chart_instances.push(chart);
					chart.render();
				});
			}).catch(error => {
				frappe.msgprint({
					title: 'Chart Error',
					message: error.message || 'Could not load charts.',
					indicator: 'red'
				});
			});
		},

		render_charts() {
			let cg = {}, ig = {};
			(this.data || []).forEach(r => {
				let g = r.customer_group || 'Unknown';
				cg[g] = (cg[g] || 0) + (r.amount || 0);
				let h = r.item_group || 'Unknown';
				ig[h] = (ig[h] || 0) + (r.amount || 0);
			});
			$('#chart-cg').empty();
			if (Object.keys(cg).length) {
				new frappe.Chart('#chart-cg', {
					type: 'bar',
					data: { labels: Object.keys(cg), datasets: [{ name: 'Sales', values: Object.values(cg) }] },
					colors: ['#1a3a5c'], height: 220
				});
			} else {
				$('#chart-cg').html('<p style="text-align:center;color:#aaa;padding:80px 0;">No data</p>');
			}
			$('#chart-ig').empty();
			if (Object.keys(ig).length) {
				new frappe.Chart('#chart-ig', {
					type: 'bar',
					data: { labels: Object.keys(ig), datasets: [{ name: 'Sales', values: Object.values(ig) }] },
					colors: ['#2e7d32'], height: 220
				});
			} else {
				$('#chart-ig').html('<p style="text-align:center;color:#aaa;padding:80px 0;">No data</p>');
			}
		}
	};

	// ── Initial Load ──────────────────────────────────────────────────
	view.load_data();
};