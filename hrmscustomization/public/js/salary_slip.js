// frappe.ui.form.on('Salary Slip', {
//     employee: function(frm) {
//         if (frm.doc.employee && !frm.doc.start_date && !frm.doc.end_date) {

//         if (frm.doc.payroll_entry) {
//             frm.set_value('salary_structure', "Default");
//             return;
//         }

//         frappe.call({
//             method: "hrmscustomization.events.salary_slip.get_encashment_leave",
//             args: {
//                 employee: frm.doc.employee
//             },
//             callback: function(r) {
//                 if (r.message && r.message.from_date) {
//                         frm.set_value('start_date', r.message.start_date);
//                         frm.set_value('end_date', r.message.end_date);
//                         frm.set_value('custom_leave_settlement_paid_days', r.message.total_leave_days);
//                         frm.set_value('salary_structure', "Leave Settlement");
//                 } else {
//                     frappe.msgprint("No approved 'Annual Leave' found for this employee.");
//                     frm.set_value('custom_leave_settlement_paid_days', 0);
//                 }
//             }
//         });
//     }
// },
// set_end_date: function (frm) {
//     if (frm.doc.employee ) {
// 		frappe.call({
// 			method: "hrmscustomization.events.salary_slip.get_encashment_leave",
// 			args: {
//                 employee: frm.doc.employee
// 			},
// 			callback: function (r) {
// 				if (r.message) {
//                     frm.set_value('end_date', r.message.end_date);
// 				}
// 			},
// 		});
//     }
// 	},
//     payroll_frequency: function (frm) {
// 		frm.trigger("toggle_fields");
		
// 	},
// });
