frappe.ui.form.on('Overtime Approval Request', {
    refresh: function(frm) {
        if (frm.doc.docstatus === 0) {
            frm.add_custom_button(__('Fetch Overtime Records'), function() {
                frm.call({
                    method: 'fetch_overtime_records',
                    doc: frm.doc,
                    callback: function(r) {
                        frm.refresh_field('overtime_details');
                    }
                });
            }, __('Actions'));
        }
        
        if (frm.doc.docstatus === 0 && frm.doc.overtime_details && frm.doc.overtime_details.length > 0) {
            frm.add_custom_button(__('Approve'), function() {
                frm.set_value('status', 'Approved');
                frm.set_value('approver', frappe.session.user);
                frm.set_value('approval_date', frappe.datetime.get_today());
                frm.save();
            }, __('Actions'));
            
            frm.add_custom_button(__('Reject'), function() {
                frappe.prompt({
                    label: 'Rejection Comments',
                    fieldname: 'comments',
                    fieldtype: 'Small Text',
                    reqd: 1
                }, function(values) {
                    frm.set_value('status', 'Rejected');
                    frm.set_value('comments', values.comments);
                    frm.set_value('approver', frappe.session.user);
                    frm.set_value('approval_date', frappe.datetime.get_today());
                    frm.save();
                });
            }, __('Actions'));
        }
    },
    
    from_date: function(frm) {
        if (frm.doc.from_date && !frm.doc.to_date) {
            frm.set_value('to_date', frm.doc.from_date);
        }
    }
});

frappe.ui.form.on('Overtime Approval Request Item', {
    overtime_details_add: function(frm, cdt, cdn) {
        
    },
    
    normal_ot_hours: function(frm, cdt, cdn) {
        calculate_total_ot(frm, cdt, cdn);
    },
    
    holiday_ot_hours: function(frm, cdt, cdn) {
        calculate_total_ot(frm, cdt, cdn);
    },
    
    special_ot_hours: function(frm, cdt, cdn) {
        calculate_total_ot(frm, cdt, cdn);
    }
});

function calculate_total_ot(frm, cdt, cdn) {
    let row = frappe.get_doc(cdt, cdn);
    let total = (row.normal_ot_hours || 0) + (row.holiday_ot_hours || 0) + (row.special_ot_hours || 0);
    frappe.model.set_value(cdt, cdn, 'total_ot_hours', total);
}