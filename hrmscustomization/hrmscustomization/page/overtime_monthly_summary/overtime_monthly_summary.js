frappe.pages['overtime-monthly-summary'].on_page_load = function(wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: 'Overtime Monthly Summary',
		single_column: true
	});

	// Create the page content directly
	createPageContent(page);
	
	// Set up the page functionality
	setupPage(page);
};

function createPageContent(page) {
	const html = `
		<div class="ot-summary-page" style="margin: 20px;">
			<!-- Summary Cards -->
			<div class="summary-cards" style="display: flex; gap: 20px; margin-bottom: 30px; flex-wrap: wrap;">
				<div class="summary-card" style="flex: 1; min-width: 200px; background: white; border-radius: 8px; padding: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); border-left: 4px solid #007bff;">
					<div class="card-value" style="font-size: 2rem; font-weight: bold; color: #333; margin-bottom: 5px;" id="total-employees">-</div>
					<div class="card-label" style="color: #666; font-size: 0.9rem;">Total Employees</div>
				</div>
				<div class="summary-card" style="flex: 1; min-width: 200px; background: white; border-radius: 8px; padding: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); border-left: 4px solid #17a2b8;">
					<div class="card-value" style="font-size: 2rem; font-weight: bold; color: #333; margin-bottom: 5px;" id="total-ot-hours">-</div>
					<div class="card-label" style="color: #666; font-size: 0.9rem;">Total OT Hours</div>
				</div>
				<div class="summary-card" style="flex: 1; min-width: 200px; background: white; border-radius: 8px; padding: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); border-left: 4px solid #ffc107;">
					<div class="card-value" style="font-size: 2rem; font-weight: bold; color: #333; margin-bottom: 5px;" id="pending-records">-</div>
					<div class="card-label" style="color: #666; font-size: 0.9rem;">Pending Approvals</div>
				</div>
				<div class="summary-card" style="flex: 1; min-width: 200px; background: white; border-radius: 8px; padding: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); border-left: 4px solid #28a745;">
					<div class="card-value" style="font-size: 2rem; font-weight: bold; color: #333; margin-bottom: 5px;" id="approved-records">-</div>
					<div class="card-label" style="color: #666; font-size: 0.9rem;">Approved Records</div>
				</div>
			</div>
			
			<!-- Filters Section -->
			<div class="filters-section" style="background: white; padding: 20px; border-radius: 8px; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
				<div class="filters-row" style="display: flex; gap: 20px; align-items: end; flex-wrap: wrap;">
					<div class="filter-group" style="flex: 1; min-width: 150px;">
						<label style="display: block; margin-bottom: 5px; font-weight: 500;">Month</label>
						<select id="month-select" style="width: 100%; padding: 8px 12px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;">
							<option value="1">January</option>
							<option value="2">February</option>
							<option value="3">March</option>
							<option value="4">April</option>
							<option value="5">May</option>
							<option value="6">June</option>
							<option value="7">July</option>
							<option value="8">August</option>
							<option value="9">September</option>
							<option value="10">October</option>
							<option value="11">November</option>
							<option value="12">December</option>
						</select>
					</div>
					<div class="filter-group" style="flex: 1; min-width: 150px;">
						<label style="display: block; margin-bottom: 5px; font-weight: 500;">Year</label>
						<select id="year-select" style="width: 100%; padding: 8px 12px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;"></select>
					</div>
					<div class="filter-group" style="flex: 1; min-width: 150px;">
						<label style="display: block; margin-bottom: 5px; font-weight: 500;">Department</label>
						<select id="department-select" style="width: 100%; padding: 8px 12px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px;">
							<option value="">All Departments</option>
						</select>
					</div>
					<div class="filter-group">
						<button class="btn btn-primary" id="filter-btn">Filter</button>
					</div>
				</div>
			</div>
			
			<!-- Monthly Calendar View -->
			<div class="monthly-calendar-view" style="background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
				<div class="table-header" style="background: #f8f9fa; padding: 15px 20px; border-bottom: 1px solid #dee2e6; display: flex; justify-content: space-between; align-items: center;">
					<h3 id="table-title">Monthly Overtime Calendar</h3>
					<div class="bulk-actions" style="display: flex; gap: 10px; align-items: center;">
						<button class="btn btn-success" id="approve-selected-btn" disabled>Approve Selected</button>
						<button class="btn btn-primary" id="create-request-btn" disabled>Create & Submit Request</button>
						<span id="selected-count">0 selected</span>
					</div>
				</div>
				
				<div id="calendar-container" style="overflow-x: auto; max-height: 600px; overflow-y: auto;">
					<div class="loading" style="text-align: center; padding: 40px; color: #666;">Loading...</div>
				</div>
			</div>
			
			<!-- Existing Approval Requests -->
			<div id="existing-requests-section" style="background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 4px rgba(0,0,0,0.1); margin-top: 20px; display: none;">
				<div class="table-header" style="background: #e3f2fd; padding: 15px 20px; border-bottom: 1px solid #dee2e6;">
					<h3>Existing Overtime Approval Requests</h3>
				</div>
				<div id="existing-requests-container">
					<div class="loading" style="text-align: center; padding: 40px; color: #666;">Loading...</div>
				</div>
			</div>
		</div>
	`;
	
	page.main.html(html);
}

function setupPage(page) {
	let currentData = [];
	let selectedRecords = new Set();
	
	// Initialize page elements
	initializePage();
	loadDepartments();
	loadData();
	
	function initializePage() {
		// Set current month/year
		const now = new Date();
		page.main.find('#month-select').val(now.getMonth() + 1);
		
		// Populate year dropdown
		const yearSelect = page.main.find('#year-select');
		const currentYear = now.getFullYear();
		for (let year = currentYear - 2; year <= currentYear + 1; year++) {
			yearSelect.append($('<option>', {
				value: year,
				text: year,
				selected: year === currentYear
			}));
		}
		
		// Bind filter button
		page.main.find('#filter-btn').on('click', loadData);
		
		// Bind action buttons
		page.main.find('#create-request-btn').on('click', createApprovalRequest);
		page.main.find('#approve-selected-btn').on('click', approveSelectedCells);
	}
	
	function loadDepartments() {
		frappe.call({
			method: 'hrmscustomization.hrmscustomization.page.overtime_monthly_summary.overtime_monthly_summary.get_departments',
			callback: function(r) {
				if (r.message) {
					const select = page.main.find('#department-select');
					r.message.forEach(dept => {
						select.append($('<option>', {
							value: dept,
							text: dept
						}));
					});
				}
			}
		});
	}
	
	function loadData() {
		const month = page.main.find('#month-select').val();
		const year = page.main.find('#year-select').val();
		const department = page.main.find('#department-select').val();
		
		page.main.find('#calendar-container').html('<div class="loading">Loading...</div>');
		
		frappe.call({
			method: 'hrmscustomization.hrmscustomization.page.overtime_monthly_summary.overtime_monthly_summary.get_monthly_overtime_summary',
			args: {
				month: month,
				year: year,
				department: department
			},
			callback: function(r) {
				if (r.message) {
					currentData = r.message;
					updateSummaryCards(r.message);
					renderCalendar(r.message);
					updateTableTitle(r.message.month, r.message.year);
					loadExistingRequests();
				}
			}
		});
	}
	
	function updateSummaryCards(data) {
		const stats = data.summary_stats || {};
		page.main.find('#total-employees').text(stats.total_employees || 0);
		page.main.find('#total-ot-hours').text(stats.total_calculated_ot || 0);
		page.main.find('#pending-records').text(stats.total_pending_ot || 0);
		page.main.find('#approved-records').text(stats.total_approved_ot || 0);
	}
	
	function updateTableTitle(month, year) {
		page.main.find('#table-title').text(`Monthly Overtime Calendar - ${month} ${year}`);
	}
	
	function renderCalendar(data) {
		const container = page.main.find('#calendar-container');
		
		if (!data.employees || data.employees.length === 0) {
			container.html('<div class="no-data">No employees found for the selected criteria.</div>');
			return;
		}
		
		// Create days header
		let html = `
			<table class="table table-bordered" style="width: 100%; border-collapse: collapse; margin: 0; font-size: 12px;">
				<thead>
					<tr style="background: #e3f2fd;">
						<th style="position: sticky; left: 0; background: #e3f2fd; padding: 8px; min-width: 150px; z-index: 10;">
							<input type="checkbox" id="select-all-cells" style="margin-right: 5px;">Employee
						</th>
		`;
		
		// Add day headers
		for (let day = 1; day <= data.days_in_month; day++) {
			html += `<th style="padding: 4px; text-align: center; min-width: 45px;">${day}</th>`;
		}
		html += '</tr></thead><tbody>';
		
		// Add employee rows
		data.employees.forEach(employee => {
			const empData = data.calendar_data[employee.employee];
			html += `
				<tr>
					<td style="position: sticky; left: 0; background: white; padding: 8px; border-right: 2px solid #dee2e6; z-index: 5;">
						<strong style="font-size: 11px;">${employee.employee_name}</strong><br>
						<small style="color: #666; font-size: 10px;">${employee.employee}</small><br>
						<small style="color: #888; font-size: 9px;">${employee.department || ''}</small>
					</td>
			`;
			
			// Add day cells
			for (let day = 1; day <= data.days_in_month; day++) {
				const dayData = empData.days[day];
				let cellContent = '';
				let cellStyle = 'padding: 2px; text-align: center; font-size: 10px; cursor: pointer; min-height: 30px; vertical-align: middle;';
				let cellClass = 'ot-cell';
				
				if (dayData && dayData.has_overtime) {
					const calculatedOt = dayData.calculated_ot || 0;
					const approvedOt = dayData.approved_ot || 0;
					
					if (dayData.is_approved) {
						// Already approved - show in green
						cellContent = `<div style="color: #28a745; font-weight: bold;">${approvedOt}</div>`;
						cellStyle += ' background: #d4edda;';
						cellClass += ' approved';
					} else if (approvedOt > 0) {
						// Pending approval - show in yellow
						cellContent = `<div style="color: #856404; font-weight: bold;">${approvedOt}</div>`;
						cellStyle += ' background: #fff3cd;';
						cellClass += ' pending';
					} else if (calculatedOt > 0) {
						// Calculated but not in request - show in blue with checkbox and editable value
						cellContent = `
							<input type="checkbox" class="cell-checkbox" 
								   data-employee="${employee.employee}" 
								   data-day="${day}" 
								   data-attendance-id="${dayData.attendance_id}"
								   style="margin-bottom: 2px;">
							<div style="color: #007bff; font-weight: bold; cursor: pointer;" 
								 class="ot-value-editable" 
								 data-attendance-id="${dayData.attendance_id}"
								 title="Double-click to edit">${calculatedOt}</div>
						`;
						cellStyle += ' background: #cce5ff;';
						cellClass += ' calculated';
					}
					
					// Add tooltip info
					cellContent = `<div class="${cellClass}" 
						data-employee="${employee.employee}"
						data-day="${day}"
						data-calculated="${calculatedOt}"
						data-approved="${approvedOt}"
						data-status="${dayData.attendance_status}"
						data-hours="${dayData.working_hours}"
						title="Date: ${dayData.attendance_date}&#10;Status: ${dayData.attendance_status}&#10;Hours: ${dayData.working_hours}&#10;Calculated OT: ${calculatedOt}&#10;Approved OT: ${approvedOt}"
						style="${cellStyle}">${cellContent}</div>`;
				} else {
					// No overtime
					cellContent = `<div style="${cellStyle}">-</div>`;
				}
				
				html += `<td>${cellContent}</td>`;
			}
			
			html += '</tr>';
		});
		
		html += '</tbody></table>';
		
		// Add legend
		html += `
			<div style="margin-top: 15px; padding: 10px; background: #f8f9fa; border-radius: 4px; font-size: 11px;">
				<strong>Legend:</strong>
				<span style="display: inline-block; margin-left: 15px; padding: 2px 6px; background: #cce5ff; border-radius: 2px;">
					🔵 Blue: Calculated OT (Double-click to edit)
				</span>
				<span style="display: inline-block; margin-left: 10px; padding: 2px 6px; background: #fff3cd; border-radius: 2px;">
					🟡 Yellow: Pending Approval
				</span>
				<span style="display: inline-block; margin-left: 10px; padding: 2px 6px; background: #d4edda; border-radius: 2px;">
					🟢 Green: Approved
				</span>
			</div>
		`;
		
		container.html(html);
		
		// Bind events
		container.find('#select-all-cells').on('change', toggleSelectAllCells);
		container.find('.cell-checkbox').on('change', toggleCellSelection);
		container.find('.ot-cell').on('click', function(e) {
			if (!$(e.target).hasClass('cell-checkbox') && !$(e.target).hasClass('ot-value-editable')) {
				showCellDetails($(this));
			}
		});
		
		// Bind double-click edit for overtime values
		container.find('.ot-value-editable').on('dblclick', function(e) {
			e.stopPropagation();
			editOvertimeValue($(this));
		});
	}
	
	function toggleSelectAllCells() {
		const isChecked = page.main.find('#select-all-cells').is(':checked');
		const cellCheckboxes = page.main.find('.cell-checkbox');
		
		cellCheckboxes.each(function() {
			$(this).prop('checked', isChecked);
			toggleCellSelection.call(this);
		});
	}
	
	function toggleCellSelection() {
		const employee = $(this).data('employee');
		const day = $(this).data('day');
		const cellId = `${employee}-${day}`;
		
		if ($(this).is(':checked')) {
			selectedRecords.add(cellId);
		} else {
			selectedRecords.delete(cellId);
			page.main.find('#select-all-cells').prop('checked', false);
		}
		
		updateBulkActionButton();
	}
	
	function updateBulkActionButton() {
		const count = selectedRecords.size;
		const createBtn = page.main.find('#create-request-btn');
		const approveBtn = page.main.find('#approve-selected-btn');
		const countSpan = page.main.find('#selected-count');
		
		createBtn.prop('disabled', count === 0);
		approveBtn.prop('disabled', count === 0);
		countSpan.text(`${count} days selected`);
	}
	
	function editOvertimeValue(valueElement) {
		const attendanceId = valueElement.data('attendance-id');
		const currentValue = parseFloat(valueElement.text()) || 0;
		
		frappe.prompt([
			{
				fieldname: 'new_value',
				fieldtype: 'Float',
				label: 'Overtime Hours',
				default: currentValue,
				precision: 2,
				reqd: 1
			},
			{
				fieldname: 'comments',
				fieldtype: 'Small Text',
				label: 'Reason for Change',
				description: 'Optional comment explaining the change'
			}
		], function(values) {
			if (values.new_value === currentValue) {
				frappe.show_alert('No change in value', 'orange');
				return;
			}
			
			frappe.call({
				method: 'hrmscustomization.hrmscustomization.page.overtime_monthly_summary.overtime_monthly_summary.update_overtime_value',
				args: {
					attendance_id: attendanceId,
					new_value: values.new_value,
					comments: values.comments || ''
				},
				callback: function(r) {
					if (r.message) {
						frappe.show_alert({
							message: r.message.message,
							indicator: 'green'
						});
						
						// Update the cell value
						valueElement.text(r.message.new_value);
						
						// Refresh the summary
						loadData();
					}
				}
			});
		}, 'Edit Overtime Value', 'Update');
	}
	
	function showCellDetails(cellElement) {
		const employee = cellElement.data('employee');
		const day = cellElement.data('day');
		const calculated = cellElement.data('calculated') || 0;
		const approved = cellElement.data('approved') || 0;
		const status = cellElement.data('status');
		const hours = cellElement.data('hours') || 0;
		
		const month = page.main.find('#month-select').val();
		const year = page.main.find('#year-select').val();
		const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
		
		frappe.msgprint({
			title: `Overtime Details`,
			message: `
				<table class="table table-bordered">
					<tr><th>Employee:</th><td>${employee}</td></tr>
					<tr><th>Date:</th><td>${frappe.datetime.str_to_user(date)}</td></tr>
					<tr><th>Attendance:</th><td>${status}</td></tr>
					<tr><th>Working Hours:</th><td>${hours}</td></tr>
					<tr><th>Calculated OT:</th><td>${calculated}</td></tr>
					<tr><th>Approved OT:</th><td>${approved}</td></tr>
				</table>
			`
		});
	}
	
	function approveSelectedCells() {
		if (selectedRecords.size === 0) return;
		
		const selectedCells = Array.from(selectedRecords);
		const attendanceIds = [];
		
		// Get attendance IDs from selected cells
		selectedCells.forEach(cellId => {
			const checkbox = page.main.find(`.cell-checkbox[data-employee="${cellId.split('-')[0]}"][data-day="${cellId.split('-')[1]}"]`);
			const attendanceId = checkbox.data('attendance-id');
			if (attendanceId) {
				attendanceIds.push(attendanceId);
			}
		});
		
		if (attendanceIds.length === 0) {
			frappe.msgprint('No valid attendance records found for selected cells.');
			return;
		}
		
		frappe.prompt([
			{
				fieldname: 'comments',
				fieldtype: 'Text',
				label: 'Comments',
				description: 'Optional approval comments'
			}
		], function(values) {
			frappe.call({
				method: 'hrmscustomization.hrmscustomization.page.overtime_monthly_summary.overtime_monthly_summary.approve_calculated_overtime',
				args: {
					attendance_ids: attendanceIds,
					comments: values.comments || ''
				},
				callback: function(r) {
					if (r.message) {
						frappe.show_alert({
							message: r.message.message,
							indicator: 'green'
						});
						
						// Reset selection and reload data
						selectedRecords.clear();
						loadData();
					}
				}
			});
		}, 'Approve Overtime', 'Approve');
	}
	
	function createApprovalRequest() {
		if (selectedRecords.size === 0) return;
		
		// Extract unique employees from selected cells
		const employees = [...new Set(Array.from(selectedRecords).map(cellId => cellId.split('-')[0]))];
		const month = page.main.find('#month-select').val();
		const year = page.main.find('#year-select').val();
		const department = page.main.find('#department-select').val();
		
		frappe.prompt([
			{
				fieldname: 'comments',
				fieldtype: 'Text',
				label: 'Comments',
				description: 'Optional comments for the approval request (will be auto-approved and submitted)'
			}
		], function(values) {
			frappe.call({
				method: 'hrmscustomization.hrmscustomization.page.overtime_monthly_summary.overtime_monthly_summary.create_approval_request_for_month',
				args: {
					month: month,
					year: year,
					department: department,
					employees: employees,
					comments: values.comments || ''
				},
				callback: function(r) {
					if (r.message) {
						frappe.show_alert({
							message: r.message.message,
							indicator: 'green'
						});
						
						// Show option to open the created request
						frappe.msgprint({
							title: 'Approval Request Created & Submitted',
							message: `${r.message.message}<br><br>
								<a href="${r.message.url}" class="btn btn-primary btn-sm" target="_blank">
									View Request: ${r.message.approval_request}
								</a>`
						});
						
						// Reset selection and reload data
						selectedRecords.clear();
						loadData();
					}
				}
			});
		}, 'Create & Submit Approval Request', 'Create & Submit');
	}
	
	function loadExistingRequests() {
		const month = page.main.find('#month-select').val();
		const year = page.main.find('#year-select').val();
		const department = page.main.find('#department-select').val();
		
		frappe.call({
			method: 'hrmscustomization.hrmscustomization.page.overtime_monthly_summary.overtime_monthly_summary.get_existing_approval_requests',
			args: {
				month: month,
				year: year,
				department: department
			},
			callback: function(r) {
				if (r.message && r.message.length > 0) {
					renderExistingRequests(r.message);
					page.main.find('#existing-requests-section').show();
				} else {
					page.main.find('#existing-requests-section').hide();
				}
			}
		});
	}
	
	function renderExistingRequests(requests) {
		let html = `
			<table class="table table-bordered" style="margin: 0;">
				<thead>
					<tr style="background: #f8f9fa;">
						<th style="padding: 12px 15px;">Request ID</th>
						<th style="padding: 12px 15px;">Status</th>
						<th style="padding: 12px 15px;">Date Range</th>
						<th style="padding: 12px 15px;">Department</th>
						<th style="padding: 12px 15px;">Records</th>
						<th style="padding: 12px 15px;">Approver</th>
						<th style="padding: 12px 15px;">Action</th>
					</tr>
				</thead>
				<tbody>
		`;
		
		requests.forEach(req => {
			const statusBadge = req.status === 'Approved' ? 'badge-success' : 
							   req.status === 'Rejected' ? 'badge-danger' : 'badge-warning';
			
			html += `
				<tr>
					<td style="padding: 12px 15px;">
						<a href="/app/overtime-approval-request/${req.name}" target="_blank">${req.name}</a>
					</td>
					<td style="padding: 12px 15px;">
						<span class="badge ${statusBadge}">${req.status}</span>
					</td>
					<td style="padding: 12px 15px;">
						${frappe.datetime.str_to_user(req.from_date)} to ${frappe.datetime.str_to_user(req.to_date)}
					</td>
					<td style="padding: 12px 15px;">${req.department || 'All'}</td>
					<td style="padding: 12px 15px; text-align: center;">${req.total_records}</td>
					<td style="padding: 12px 15px;">${req.approver || '-'}</td>
					<td style="padding: 12px 15px;">
						${req.status === 'Draft' ? 
							`<button class="btn btn-sm btn-success approve-request-btn" data-request="${req.name}">
								Approve
							</button>` : 
							'<span class="text-muted">-</span>'
						}
					</td>
				</tr>
			`;
		});
		
		html += '</tbody></table>';
		
		const container = page.main.find('#existing-requests-container');
		container.html(html);
		
		// Bind approve buttons
		container.find('.approve-request-btn').on('click', function() {
			const requestName = $(this).data('request');
			approveExistingRequest(requestName);
		});
	}
	
	function approveExistingRequest(requestName) {
		frappe.prompt([
			{
				fieldname: 'comments',
				fieldtype: 'Text',
				label: 'Comments',
				description: 'Optional approval comments'
			}
		], function(values) {
			frappe.call({
				method: 'hrmscustomization.hrmscustomization.page.overtime_monthly_summary.overtime_monthly_summary.bulk_approve_existing_request',
				args: {
					approval_request_name: requestName,
					comments: values.comments || ''
				},
				callback: function(r) {
					if (r.message) {
						frappe.show_alert({
							message: r.message.message,
							indicator: 'green'
						});
						
						// Reload data
						loadData();
					}
				}
			});
		}, 'Approve Request', 'Approve');
	}
	
}