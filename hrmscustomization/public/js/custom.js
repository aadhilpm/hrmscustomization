frappe.ui.form.on("Stock Entry", {
    refresh(frm) {
        toggle_material_issue_fields(frm);
        set_expense_accounts(frm);
    },

    stock_entry_type(frm) {
        toggle_material_issue_fields(frm);
    },

    custom_account(frm) {
        set_expense_accounts(frm);
    },

    items_add(frm, cdt, cdn) {
        const row = locals[cdt][cdn];

        if (frm.doc.custom_account) {
            frappe.model.set_value(
                cdt,
                cdn,
                "expense_account",
                frm.doc.custom_account
            );
        }

        if (frm.doc.project && !row.project) {
            frappe.model.set_value(
                cdt,
                cdn,
                "project",
                frm.doc.project
            );
        }

        toggle_material_issue_fields(frm);
    },

    project(frm) {
        (frm.doc.items || []).forEach(row => {
            if (!row.project) {
                row.project = frm.doc.project;
            }
        });

        frm.refresh_field("items");
    }
});


function set_expense_accounts(frm) {
    if (!frm.doc.custom_account) {
        return;
    }

    (frm.doc.items || []).forEach(row => {
        // custom_account ki value directly expense_account mein set hogi
        row.expense_account = frm.doc.custom_account;
    });

    frm.refresh_field("items");
}


function toggle_material_issue_fields(frm) {
    const is_material_issue =
        frm.doc.stock_entry_type === "Material Issue";

    frm.set_df_property(
        "custom_reason_code",
        "reqd",
        0
    );

    if (frm.fields_dict.items && frm.fields_dict.items.grid) {
        frm.fields_dict.items.grid.update_docfield_property(
            "custom_issue_reference",
            "reqd",
            is_material_issue ? 1 : 0
        );
    }

    frm.refresh_field("items");
}


frappe.ui.form.on("Stock Entry Detail", {
    item_code(frm, cdt, cdn) {
        const row = locals[cdt][cdn];

        if (frm.doc.custom_account) {
            frappe.model.set_value(
                cdt,
                cdn,
                "expense_account",
                frm.doc.custom_account
            );
        }

        if (frm.doc.project && !row.project) {
            frappe.model.set_value(
                cdt,
                cdn,
                "project",
                frm.doc.project
            );
        }
    }
});