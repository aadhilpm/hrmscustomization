frappe.ui.form.on('Stock Entry', {
    refresh: function(frm) {
        toggle_material_issue_fields(frm);
    },

    stock_entry_type: function(frm) {
        toggle_material_issue_fields(frm);
    },

    items_add: function(frm, cdt, cdn) {
        let row = locals[cdt][cdn];

        if (frm.doc.custom_account && !row.expense_account) {
            row.expense_account = frm.doc.custom_account;
        }
        if (frm.doc.project && !row.project) {
            row.project = frm.doc.project;
        }

        toggle_material_issue_fields(frm);
        frm.refresh_field('items');
    },

    custom_account: function(frm) {
        frm.doc.items.forEach(row => {
            if (!row.expense_account) {
                row.expense_account = frm.doc.custom_account;
            }
        });
        frm.refresh_field('items');
    },

    project: function(frm) {
        frm.doc.items.forEach(row => {
            if (!row.project) {
                row.project = frm.doc.project;
            }
        });
        frm.refresh_field('items');
    }
});


function toggle_material_issue_fields(frm) {
    const is_material_issue = frm.doc.stock_entry_type === "Material Issue";

    frm.set_df_property(
        "custom_reason_code",
        "reqd",
        is_material_issue ? 1 : 0
    );

    frm.fields_dict.items.grid.update_docfield_property(
        "custom_issue_reference",
        "reqd",
        is_material_issue ? 1 : 0
    );

    frm.refresh_field("items");
}



function toggle_custom_fields(frm) {
    let is_material_issue = frm.doc.stock_entry_type === "Material Issue";

    frm.set_df_property("custom_reason_code", "reqd", is_material_issue ? 1 : 0);

    frm.doc.items.forEach(function(row) {
        frappe.meta.get_docfield('Stock Entry Detail', 'custom_issue_reference', frm.doc.name).reqd = is_material_issue ? 1 : 0;
    });

    frm.refresh_field('items');
}


frappe.ui.form.on('Stock Entry Detail', {

    item_code: function(frm, cdt, cdn) {
        let row = locals[cdt][cdn];
        if(frm.doc.custom_account) {
            row.expense_account = frm.doc.custom_account;
        }
        if(frm.doc.project) {
            row.project = frm.doc.project;
        }
        frm.refresh_field('items');
    }

});