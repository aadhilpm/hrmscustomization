frappe.pages['employee-checkin-dashboard'].on_page_load = function(wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Employee Check-in Dashboard',
		single_column: true
	});

	// Create the dashboard instance
	new EmployeeCheckinDashboard(page);
}

class EmployeeCheckinDashboard {
	constructor(page) {
		this.page = page;
		this.wrapper = $(page.body);
		this.currentPage = 1;
		this.itemsPerPage = 50;
		this.totalRecords = 0;
		this.allData = [];
		
		this.init();
	}

	init() {
		this.setup_filters();
		this.make_body();
		this.loadDropdownOptions();
		this.bind_events();
		this.loadData();
	}

	setup_filters() {
		// Add date filters
		this.page.add_field({
			fieldname: 'from_date',
			label: 'From Date',
			fieldtype: 'Date',
			default: frappe.datetime.add_days(frappe.datetime.get_today(), -30),
			change: () => this.refresh()
		});

		this.page.add_field({
			fieldname: 'to_date',
			label: 'To Date',
			fieldtype: 'Date',
			default: frappe.datetime.get_today(),
			change: () => this.refresh()
		});

		this.page.add_field({
			fieldname: 'department',
			label: 'Department',
			fieldtype: 'Link',
			options: 'Department',
			change: () => this.refresh()
		});

		this.page.add_field({
			fieldname: 'status',
			label: 'Status',
			fieldtype: 'Select',
			options: ['', 'Present', 'Absent', 'Half Day', 'Work From Home', 'On Leave'],
			change: () => this.refresh()
		});

		// Add buttons
		this.page.add_button('Refresh', () => this.refresh(), 'btn-primary');
		this.page.add_button('Export', () => this.exportToExcel(), 'btn-success');
	}

	make_body() {
		this.wrapper.html(`
			<div class="employee-checkin-dashboard">
				<!-- Summary Cards -->
				<div class="row mb-4" id="summary-cards">
					<div class="col-md-2">
						<div class="card text-center">
							<div class="card-body">
								<h4 class="card-title text-primary" id="total-records">0</h4>
								<p class="card-text">Total Records</p>
							</div>
						</div>
					</div>
					<div class="col-md-2">
						<div class="card text-center">
							<div class="card-body">
								<h4 class="card-title text-success" id="present-count">0</h4>
								<p class="card-text">Present</p>
							</div>
						</div>
					</div>
					<div class="col-md-2">
						<div class="card text-center">
							<div class="card-body">
								<h4 class="card-title text-danger" id="absent-count">0</h4>
								<p class="card-text">Absent</p>
							</div>
						</div>
					</div>
					<div class="col-md-2">
						<div class="card text-center">
							<div class="card-body">
								<h4 class="card-title text-warning" id="half-day-count">0</h4>
								<p class="card-text">Half Day</p>
							</div>
						</div>
					</div>
					<div class="col-md-2">
						<div class="card text-center">
							<div class="card-body">
								<h4 class="card-title text-info" id="wfh-count">0</h4>
								<p class="card-text">WFH</p>
							</div>
						</div>
					</div>
					<div class="col-md-2">
						<div class="card text-center">
							<div class="card-body">
								<h4 class="card-title text-secondary" id="leave-count">0</h4>
								<p class="card-text">On Leave</p>
							</div>
						</div>
					</div>
				</div>

				<!-- Data Table -->
				<div class="row">
					<div class="col-md-12">
						<div class="card">
							<div class="card-header">
								<h5>Employee Check-in Records</h5>
							</div>
							<div class="card-body">
								<div class="table-responsive">
									<table id="checkin-table" class="table table-striped table-bordered">
										<thead>
											<tr>
												<th>Employee Code</th>
												<th>Employee Name</th>
												<th>Date</th>
												<th>Time In</th>
												<th>Time Out</th>
												<th>Shift</th>
												<th>Status</th>
												<th>Working Hours</th>
											</tr>
										</thead>
										<tbody id="checkin-tbody">
											<tr>
												<td colspan="8" class="text-center">
													<div class="spinner-border" role="status">
														<span class="sr-only">Loading...</span>
													</div>
													<div>Loading data...</div>
												</td>
											</tr>
										</tbody>
									</table>
								</div>
								<div id="pagination" class="d-flex justify-content-between align-items-center mt-3">
									<div id="pagination-info">Showing 0 to 0 of 0 entries</div>
									<nav aria-label="Page navigation">
										<ul class="pagination pagination-sm mb-0" id="pagination-controls"></ul>
									</nav>
								</div>
							</div>
						</div>
					</div>
				</div>
			</div>

			<style>
			.employee-checkin-dashboard .card {
				box-shadow: 0 2px 4px rgba(0,0,0,0.1);
				border: 1px solid #e0e0e0;
			}

			.employee-checkin-dashboard .card-header {
				background-color: #f8f9fa;
				border-bottom: 1px solid #e0e0e0;
			}

			.employee-checkin-dashboard .status-present { color: #28a745 !important; font-weight: bold; }
			.employee-checkin-dashboard .status-absent { color: #dc3545 !important; font-weight: bold; }
			.employee-checkin-dashboard .status-half-day { color: #fd7e14 !important; font-weight: bold; }
			.employee-checkin-dashboard .status-wfh { color: #007bff !important; font-weight: bold; }
			.employee-checkin-dashboard .status-leave { color: #6f42c1 !important; font-weight: bold; }

			.employee-checkin-dashboard .table th {
				background-color: #f8f9fa;
				font-weight: 600;
				border-color: #dee2e6;
			}

			.employee-checkin-dashboard .spinner-border {
				width: 1.5rem;
				height: 1.5rem;
				margin-right: 10px;
			}
			</style>
		`);
	}

	bind_events() {
		// Pagination events will be bound dynamically
	}

	refresh() {
		this.currentPage = 1;
		this.loadData();
	}

	loadData() {
		const filters = {
			from_date: this.page.fields_dict.from_date.get_value(),
			to_date: this.page.fields_dict.to_date.get_value(),
			department: this.page.fields_dict.department.get_value(),
			status: this.page.fields_dict.status.get_value()
		};

		frappe.call({
			method: 'hrmscustomization.hrmscustomization.hrmscustomization.report.employee_checkin_report.employee_checkin_report.execute',
			args: { filters: filters },
			callback: (r) => {
				if (r.message) {
					this.allData = r.message[1] || [];
					this.updateSummaryCards(this.allData);
					this.renderTable(this.allData);
				} else {
					this.showError('Failed to load data');
				}
			},
			error: () => {
				this.showError('Error loading data');
			}
		});
	}

	loadDropdownOptions() {
		// Department dropdown is already handled by the Link field type
		// No additional loading needed
	}

	updateSummaryCards(data) {
		const summary = {
			total: data.length,
			present: 0,
			absent: 0,
			halfDay: 0,
			wfh: 0,
			leave: 0
		};

		data.forEach((row) => {
			switch(row.status) {
				case 'Present':
					summary.present++;
					break;
				case 'Absent':
					summary.absent++;
					break;
				case 'Half Day':
					summary.halfDay++;
					break;
				case 'Work From Home':
					summary.wfh++;
					break;
				case 'On Leave':
					summary.leave++;
					break;
			}
		});

		$('#total-records').text(summary.total);
		$('#present-count').text(summary.present);
		$('#absent-count').text(summary.absent);
		$('#half-day-count').text(summary.halfDay);
		$('#wfh-count').text(summary.wfh);
		$('#leave-count').text(summary.leave);
	}

	renderTable(data) {
		const tbody = $('#checkin-tbody');
		tbody.empty();

		if (data.length === 0) {
			tbody.append(`
				<tr>
					<td colspan="8" class="text-center">No data found</td>
				</tr>
			`);
			return;
		}

		// Calculate pagination
		this.totalRecords = data.length;
		const startIndex = (this.currentPage - 1) * this.itemsPerPage;
		const endIndex = Math.min(startIndex + this.itemsPerPage, this.totalRecords);
		const pageData = data.slice(startIndex, endIndex);

		// Render rows
		pageData.forEach((row) => {
			const statusClass = this.getStatusClass(row.status);
			const workingHours = row.working_hours ? parseFloat(row.working_hours).toFixed(2) : '0.00';

			tbody.append(`
				<tr>
					<td><a href="/app/employee/${row.employee}" target="_blank">${row.employee}</a></td>
					<td>${row.employee_name || ''}</td>
					<td>${frappe.format(row.attendance_date, {fieldtype: 'Date'})}</td>
					<td>${row.in_time ? frappe.format(row.in_time, {fieldtype: 'Time'}) : '<span class="text-muted">N/A</span>'}</td>
					<td>${row.out_time ? frappe.format(row.out_time, {fieldtype: 'Time'}) : '<span class="text-muted">N/A</span>'}</td>
					<td>${row.shift ? `<a href="/app/shift-type/${row.shift}" target="_blank">${row.shift}</a>` : '<span class="text-muted">N/A</span>'}</td>
					<td><span class="${statusClass}">${row.status}</span></td>
					<td>${workingHours}</td>
				</tr>
			`);
		});

		// Update pagination info
		this.updatePaginationInfo(startIndex + 1, endIndex, this.totalRecords);
		this.renderPaginationControls();
	}

	getStatusClass(status) {
		switch(status) {
			case 'Present': return 'status-present';
			case 'Absent': return 'status-absent';
			case 'Half Day': return 'status-half-day';
			case 'Work From Home': return 'status-wfh';
			case 'On Leave': return 'status-leave';
			default: return '';
		}
	}

	updatePaginationInfo(start, end, total) {
		$('#pagination-info').text(`Showing ${start} to ${end} of ${total} entries`);
	}

	renderPaginationControls() {
		const totalPages = Math.ceil(this.totalRecords / this.itemsPerPage);
		const paginationControls = $('#pagination-controls');
		paginationControls.empty();

		if (totalPages <= 1) return;

		// Previous button
		const prevDisabled = this.currentPage === 1 ? 'disabled' : '';
		paginationControls.append(`
			<li class="page-item ${prevDisabled}">
				<a class="page-link" href="#" data-page="${this.currentPage - 1}">Previous</a>
			</li>
		`);

		// Page numbers
		const startPage = Math.max(1, this.currentPage - 2);
		const endPage = Math.min(totalPages, this.currentPage + 2);

		if (startPage > 1) {
			paginationControls.append('<li class="page-item"><a class="page-link" href="#" data-page="1">1</a></li>');
			if (startPage > 2) {
				paginationControls.append('<li class="page-item disabled"><span class="page-link">...</span></li>');
			}
		}

		for (let i = startPage; i <= endPage; i++) {
			const activeClass = i === this.currentPage ? 'active' : '';
			paginationControls.append(`
				<li class="page-item ${activeClass}">
					<a class="page-link" href="#" data-page="${i}">${i}</a>
				</li>
			`);
		}

		if (endPage < totalPages) {
			if (endPage < totalPages - 1) {
				paginationControls.append('<li class="page-item disabled"><span class="page-link">...</span></li>');
			}
			paginationControls.append(`<li class="page-item"><a class="page-link" href="#" data-page="${totalPages}">${totalPages}</a></li>`);
		}

		// Next button
		const nextDisabled = this.currentPage === totalPages ? 'disabled' : '';
		paginationControls.append(`
			<li class="page-item ${nextDisabled}">
				<a class="page-link" href="#" data-page="${this.currentPage + 1}">Next</a>
			</li>
		`);

		// Bind click events
		paginationControls.find('a[data-page]').click((e) => {
			e.preventDefault();
			const page = parseInt($(e.currentTarget).data('page'));
			if (page !== this.currentPage && page >= 1 && page <= totalPages) {
				this.currentPage = page;
				this.renderTable(this.allData);
			}
		});
	}

	exportToExcel() {
		if (this.allData.length === 0) {
			frappe.msgprint('No data to export');
			return;
		}

		// Prepare data for export
		const exportData = this.allData.map((row) => {
			return {
				'Employee Code': row.employee,
				'Employee Name': row.employee_name,
				'Date': row.attendance_date,
				'Time In': row.in_time,
				'Time Out': row.out_time,
				'Shift': row.shift,
				'Status': row.status,
				'Working Hours': row.working_hours
			};
		});

		// Convert to CSV
		frappe.tools.downloadify(exportData, null, `employee_checkin_report_${frappe.datetime.get_today()}`);
	}

	showError(message) {
		$('#checkin-tbody').html(`
			<tr>
				<td colspan="8" class="text-center text-danger">
					<i class="fa fa-exclamation-triangle"></i> ${message}
				</td>
			</tr>
		`);
	}
}