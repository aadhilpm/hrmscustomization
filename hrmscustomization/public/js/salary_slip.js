frappe.ui.form.on('Salary Slip', {
    employee: function(frm) {
        if (frm.doc.employee) {
            // Payroll Frequency ko Monthly set karna
            frm.set_value('payroll_frequency', 'Monthly');

            // Current month ki 1st or last date nikalna
            let today = frappe.datetime.nowdate();
            let start_date = frappe.datetime.month_start(today);
            let end_date = frappe.datetime.month_end(today);

            // Agar start_date / end_date blank hain to set karna
            if (!frm.doc.start_date) {
                frm.set_value('start_date', start_date);
            }
            if (!frm.doc.end_date) {
                frm.set_value('end_date', end_date);
            }
        }

    }
});
