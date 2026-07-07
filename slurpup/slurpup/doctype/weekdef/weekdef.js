frappe.ui.form.on('WeekDef', {
    refresh: function(frm) {
        setup_datepicker_with_month_year(frm, 'startdate');
        setup_datepicker_with_month_year(frm, 'enddate');
    },
    
    year: function(frm) {
        setup_datepicker_with_month_year(frm, 'startdate');
        setup_datepicker_with_month_year(frm, 'enddate');
    },
    
    month: function(frm) {
        setup_datepicker_with_month_year(frm, 'startdate');
        setup_datepicker_with_month_year(frm, 'enddate');
    }
});

function setup_datepicker_with_month_year(frm, fieldname) {
    let field = frm.fields_dict[fieldname];
    if (!field) return;
    
    let year = frm.doc.year;
    let month = frm.doc.month;
    
    if (!year || !month) return;
    
    // Month name to number mapping
    let monthMap = {
        'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
        'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11,
        'January': 0, 'February': 1, 'March': 2, 'April': 3, 'June': 5,
        'July': 6, 'August': 7, 'September': 8, 'October': 9, 
        'November': 10, 'December': 11
    };
    
    let monthNum = monthMap[month];
    if (monthNum === undefined) return;
    
    // Get the datepicker instance
    let datepicker = field.datepicker;
    if (!datepicker) return;
    
    // Store the original make_picker method
    if (!datepicker._original_make_picker) {
        datepicker._original_make_picker = datepicker.make_picker;
    }
    
    // Override the make_picker method
    datepicker.make_picker = function() {
        // Call original method
        datepicker._original_make_picker.call(this);
        
        // Now customize the picker
        let $picker = datepicker.$picker;
        if ($picker) {
            // Set the datepicker to show the desired month/year
            let targetDate = new Date(parseInt(year), monthNum, 1);
            
            $picker.datepicker('option', 'defaultDate', targetDate);
            $picker.datepicker('setDate', targetDate);
            
            // Update the datepicker to reflect the month/year without setting the field value
            setTimeout(() => {
                let inst = $picker.data('datepicker');
                if (inst) {
                    inst.drawMonth = monthNum;
                    inst.drawYear = parseInt(year);
                    inst.currentMonth = monthNum;
                    inst.currentYear = parseInt(year);
                    $.datepicker._updateDatepicker(inst);
                    
                    // Clear the input if no date is selected
                    if (!frm.doc[fieldname]) {
                        field.$input.val('');
                    }
                }
            }, 10);
        }
    };
    
    // Refresh the datepicker
    if (datepicker.$picker) {
        datepicker.$picker.datepicker('destroy');
        datepicker.$picker = null;
    }
}