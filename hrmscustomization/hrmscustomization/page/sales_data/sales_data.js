frappe.pages['sales-data'].on_page_load = function (wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Sales Dashboard',
		single_column: true
	});

	new SalesDataPage(page);
};

class SalesDataPage {
	constructor(page) {
		this.page = page;
		this.data = [];
		this.f = {};

		this.setup_filters();
		this.setup_html();
		this.refresh();

		setTimeout(() => {
			this.refresh();
		}, 300);
	}

	setup_filters() {
		// Filters ko force kar ke top bar mein add kar rahe hain
		this.page.clear_fields(); // pehle purane fields clear kar do

		this.f.from_date = this.page.add_field({
			fieldname: "from_date",
			label: "From Date",
			fieldtype: "Date",
			default: frappe.datetime.add_months(frappe.datetime.month_start(), -1),
			reqd: 1
		});

		this.f.to_date = this.page.add_field({
			fieldname: "to_date",
			label: "To Date",
			fieldtype: "Date",
			default: frappe.datetime.month_end(),
			reqd: 1
		});

		this.f.customer = this.page.add_field({
			fieldname: "customer",
			label: "Customer",
			fieldtype: "Link",
			options: "Customer"
		});

		this.f.customer_group = this.page.add_field({
			fieldname: "customer_group",
			label: "Customer Group",
			fieldtype: "Link",
			options: "Customer Group"
		});

		this.f.item_code = this.page.add_field({
			fieldname: "item_code",
			label: "Item",
			fieldtype: "Link",
			options: "Item"
		});

		this.f.item_group = this.page.add_field({
			fieldname: "item_group",
			label: "Item Group",
			fieldtype: "Link",
			options: "Item Group"
		});

		Object.values(this.f).forEach(field => {
			if (field) field.df.change = () => this.refresh();
		});


		this.page.set_primary_action('Refresh', () => this.refresh(), 'octicon octicon-sync');
	}

	get_filters() {
		return {
			from_date: this.f.from_date ? this.f.from_date.get_value() : '',
			to_date: this.f.to_date ? this.f.to_date.get_value() : '',
			customer: this.f.customer ? this.f.customer.get_value() : '',
			customer_group: this.f.customer_group ? this.f.customer_group.get_value() : '',
			item_code: this.f.item_code ? this.f.item_code.get_value() : '',
			item_group: this.f.item_group ? this.f.item_group.get_value() : ''
		};
	}

	setup_html() {
		$(this.page.body).html(`
			<div style="padding:15px 20px;">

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
				<div style="display:flex;gap:12px;margin-bottom:18px;">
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
	}

	refresh() {
		let filters = this.get_filters();
		console.log("🔍 Filters:", filters);

		frappe.call({
			method: 'frappe.desk.query_report.run',
			args: {
				report_name: "Sales Data",
				filters: filters,
				ignore_prepared_report: true
			},
			callback: (r) => {
				this.data = r?.message?.result || [];
				this.render();
			}
		});
	}

	render() {
		this.render_badges();
		this.render_kpis();
		this.render_table();
		this.render_top_customers();
		this.render_top_items();
		this.render_charts();
	}

	n(val, dec = 0) {
		return (parseFloat(val) || 0).toLocaleString('en', {
			minimumFractionDigits: dec,
			maximumFractionDigits: dec
		});
	}

	render_badges() {
		let d = this.data || [];
		$('#b-item-count').text(new Set(d.map(r => r.item_code).filter(Boolean)).size);
		$('#b-item-groups').text(new Set(d.map(r => r.item_group).filter(Boolean)).size);
		$('#b-customer-count').text(new Set(d.map(r => r.customer).filter(Boolean)).size);
		$('#b-customer-group').text(new Set(d.map(r => r.customer_group).filter(Boolean)).size);
		$('#b-invoice-count').text(new Set(d.map(r => r.invoice).filter(Boolean)).size);
	}

	render_kpis() {
		let d = this.data || [];
		let qty = d.reduce((s, r) => s + (r.qty || 0), 0);
		let amount = d.reduce((s, r) => s + (r.amount || 0), 0);
		let cost = d.reduce((s, r) => s + (r.cost || 0), 0);
		let margin = d.reduce((s, r) => s + (r.margin || 0), 0);
		let pct = amount ? (margin / amount * 100) : 0;

		$('#kpi-qty').text(this.n(qty, 0));
		$('#kpi-amount').text(this.n(amount, 0));
		$('#kpi-cost').text(this.n(cost, 2));
		$('#kpi-margin').text(this.n(margin, 2));
		$('#kpi-margin-pct').text(pct.toFixed(1) + '%');
	}

	render_table() {
		if (!this.data || !this.data.length) {
			$('#sales-tbody').html(`<tr><td colspan="13" style="text-align:center;padding:60px;color:#aaa;">No data found</td></tr>`);
			return;
		}

		let html = this.data.map((r, i) => `
			<tr style="background:${i % 2 === 0 ? '#fff' : '#fafafa'};">
				<td style="padding:6px 10px;"><a href="/app/sales-invoice/${r.invoice}" target="_blank">${r.invoice || ''}</a></td>
				<td style="padding:6px 10px;">${r.customer || ''}</td>
				<td style="padding:6px 10px;">${r.customer_name || ''}</td>
				<td style="padding:6px 10px;">${r.item_code || ''}</td>
				<td style="padding:6px 10px;">${r.item_name || ''}</td>
				<td style="padding:6px 10px;">${r.item_group || ''}</td>
				<td style="padding:6px 10px;text-align:right;">${this.n(r.qty, 0)}</td>
				<td style="padding:6px 10px;text-align:right;">${this.n(r.rate, 2)}</td>
				<td style="padding:6px 10px;text-align:right;">${this.n(r.amount, 2)}</td>
				<td style="padding:6px 10px;text-align:right;">${this.n(r.cost_rate, 2)}</td>
				<td style="padding:6px 10px;text-align:right;">${this.n(r.cost, 2)}</td>
				<td style="padding:6px 10px;text-align:right;">${this.n(r.margin, 2)}</td>
				<td style="padding:6px 10px;text-align:right;">${this.n(r.margin_percent, 2)}</td>
			</tr>
		`).join('');

		$('#sales-tbody').html(html);
	}

	render_top_customers() {
		let map = {};
		(this.data || []).forEach(r => {
			if (!r.customer) return;
			if (!map[r.customer]) map[r.customer] = { name: r.customer_name || '', amount: 0 };
			map[r.customer].amount += (r.amount || 0);
		});

		let rows = Object.entries(map).sort((a, b) => b[1].amount - a[1].amount).slice(0, 5);

		let html = rows.length ? rows.map((e, i) => `
			<tr style="background:${i % 2 === 0 ? '#fff' : '#fafafa'};">
				<td style="padding:6px 10px;">${e[0]}</td>
				<td style="padding:6px 10px;">${e[1].name}</td>
				<td style="padding:6px 10px;text-align:right;">${this.n(e[1].amount, 0)}</td>
			</tr>`).join('') : `<tr><td colspan="3" style="text-align:center;padding:30px;color:#aaa;">No data</td></tr>`;

		$('#top-customers-tbody').html(html);
	}

	render_top_items() {
		let map = {};
		(this.data || []).forEach(r => {
			if (!r.item_code) return;
			if (!map[r.item_code]) map[r.item_code] = { name: r.item_name || '', qty: 0, amount: 0 };
			map[r.item_code].qty += (r.qty || 0);
			map[r.item_code].amount += (r.amount || 0);
		});

		let rows = Object.entries(map).sort((a, b) => b[1].qty - a[1].qty).slice(0, 10);

		let html = rows.length ? rows.map((e, i) => `
			<tr style="background:${i % 2 === 0 ? '#fff' : '#fafafa'};">
				<td style="padding:6px 10px;">${e[1].name}</td>
				<td style="padding:6px 10px;text-align:right;">${this.n(e[1].qty, 0)}</td>
				<td style="padding:6px 10px;text-align:right;">${this.n(e[1].amount, 0)}</td>
			</tr>`).join('') : `<tr><td colspan="3" style="text-align:center;padding:30px;color:#aaa;">No data</td></tr>`;

		$('#top-items-tbody').html(html);
	}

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
				colors: ['#1a3a5c'],
				height: 220
			});
		} else {
			$('#chart-cg').html('<p style="text-align:center;color:#aaa;padding:80px 0;">No data</p>');
		}

		$('#chart-ig').empty();
		if (Object.keys(ig).length) {
			new frappe.Chart('#chart-ig', {
				type: 'bar',
				data: { labels: Object.keys(ig), datasets: [{ name: 'Sales', values: Object.values(ig) }] },
				colors: ['#2e7d32'],
				height: 220
			});
		} else {
			$('#chart-ig').html('<p style="text-align:center;color:#aaa;padding:80px 0;">No data</p>');
		}
	}
}