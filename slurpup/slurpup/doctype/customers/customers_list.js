frappe.listview_settings['Customers'] = {
    onload: function (listview) {
        // Add button when rows are selected
        listview.page.add_action_item(__('Create Orders'), () => {
            const selected = listview.get_checked_items();

            if (!selected.length) {
                frappe.msgprint(__('Please select at least one Customer.'));
                return;
            }

            // Extract selected document names
            const names = selected.map(c => c.name);

            // Create the dialog
            let d = new frappe.ui.Dialog({
                title: __('Create Subscription Orders'),
                fields: [
                    {
                        label: 'Month',
                        fieldname: 'monthtext',
                        fieldtype: 'Select',
                        options: [
                            'January', 'February', 'March', 'April', 'May', 'June',
                            'July', 'August', 'September', 'October', 'November', 'December'
                        ],
                        reqd: 1
                    },
                    {
                        label: 'Year',
                        fieldname: 'year',
                        fieldtype: 'Select',
                        options: [new Date().getFullYear(), new Date().getFullYear() + 1].join('\n'),
                        reqd: 1
                    }
                ],
                primary_action_label: __('Create'),
                primary_action(values) {
                    if (!values.monthtext || !values.year) {
                        frappe.msgprint(__('Please select both Month and Year.'));
                        return;
                    }

                    // Disable past months if current year is selected
                    const currentYear = new Date().getFullYear();
                    const currentMonth = new Date().getMonth() + 1; // 1-based
                    const selectedMonth = new Date(`${values.monthtext} 1, ${values.year}`).getMonth() + 1;

                    if (parseInt(values.year) === currentYear && selectedMonth < currentMonth) {
                        frappe.msgprint(__('Past months are not allowed for current year.'));
                        return;
                    }

                    frappe.call({
                        method: 'slurpup.api.orders.create_subscription_orders',
                        freeze: true,
                        freeze_message: __('Creating subscription orders...'),
                        args: {
                            names: names,
                            monthtext: values.monthtext,
                            year: values.year
                        },
                        callback: function (r) {
                            if (!r.exc) {
                                frappe.msgprint({
                                    title: __('Success'),
                                    indicator: 'green',
                                    message: __(`Created ${r.message.created_orders.length} order(s).`)
                                });
                                listview.refresh();
                            }
                        }
                    });

                    d.hide();
                }
            });

            // Handle disabling past months dynamically
            d.fields_dict.year.df.onchange = () => {
                const selectedYear = parseInt(d.get_value('year'));
                const currentYear = new Date().getFullYear();
                const currentMonth = new Date().getMonth() + 1;

                const monthField = d.fields_dict.monthtext.$input;
                monthField.find('option').each(function (index) {
                    const optionMonth = index + 1;
                    if (selectedYear === currentYear && optionMonth < currentMonth) {
                        $(this).attr('disabled', true).css('color', '#aaa');
                    } else {
                        $(this).attr('disabled', false).css('color', '');
                    }
                });
            };

            // Set defaults
            d.set_value('year', new Date().getFullYear());
            d.show();
        });
    }
};