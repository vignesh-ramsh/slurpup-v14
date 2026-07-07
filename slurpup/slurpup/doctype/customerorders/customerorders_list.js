frappe.listview_settings['CustomerOrders'] = {
    add_fields: ["customer", "creation"],

    onload: function (listview) {

        // ---- 1️⃣ Generate Invoice Action ----
        listview.page.add_action_item(__('Generate Invoice'), () => {
            const selected = listview.get_checked_items();

            if (!selected.length) {
                frappe.msgprint(__('Please select at least one Customer Order.'));
                return;
            }

            const docnames = selected.map(d => d.name);

            frappe.call({
                method: 'slurpup.api.invoice.create_invoices',
                freeze: true,
                freeze_message: __('Generating invoices...'),
                args: { docnames: docnames },
                callback: function (r) {
                    if (!r.exc) {
                        frappe.msgprint({
                            title: __('Success'),
                            indicator: 'green',
                            message: __(`Invoices created successfully for ${docnames.length} order(s).`)
                        });
                        listview.refresh();
                    } else {
                        frappe.msgprint({
                            title: __('Error'),
                            indicator: 'red',
                            message: __('An error occurred while generating invoices.')
                        });
                    }
                }
            });
        });

        // ---- 2️⃣ Calendar View Action ----
        listview.page.add_action_item(__('Calendar View'), () => {
            show_simple_calendar();
        });
    }
};

function show_simple_calendar() {
    // Create dialog for calendar
    let dialog = new frappe.ui.Dialog({
        title: __('CustomerOrders Delivery Calendar'),
        size: 'extra-large',
        fields: [
            {
                fieldtype: 'HTML',
                fieldname: 'calendar_html'
            }
        ],
        primary_action_label: __('Close'),
        primary_action: function() {
            dialog.hide();
        }
    });
    
    // Simple calendar HTML with CSS
    dialog.fields_dict.calendar_html.$wrapper.html(`
        <style>
        .simple-calendar {
            width: 100%;
            border-collapse: collapse;
            margin: 20px 0;
        }
        .simple-calendar th, .simple-calendar td {
            border: 1px solid #ddd;
            padding: 8px;
            text-align: left;
            vertical-align: top;
            height: 120px;
            width: 14.28%;
        }
        .simple-calendar th {
            background-color: #f5f5f5;
            height: 40px;
            text-align: center;
            font-weight: bold;
        }
        .calendar-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 20px;
        }
        .calendar-nav {
            background: #007bff;
            color: white;
            border: none;
            padding: 10px 15px;
            cursor: pointer;
            border-radius: 5px;
        }
        .calendar-nav:hover {
            background: #0056b3;
        }
        .calendar-title {
            font-size: 18px;
            font-weight: bold;
        }
        .calendar-event {
            background: #007bff;
            color: white;
            padding: 2px 5px;
            margin: 2px 0;
            border-radius: 3px;
            font-size: 11px;
            cursor: pointer;
            display: block;
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .calendar-event:hover {
            background: #0056b3;
        }
        .calendar-date {
            font-weight: bold;
            color: #666;
            margin-bottom: 5px;
        }
        .today {
            background-color: #fff3cd;
        }
        .loading {
            text-align: center;
            padding: 50px;
            font-size: 16px;
        }
        </style>
        <div id="simple-calendar-container">
            <div class="loading">Loading calendar...</div>
        </div>
    `);
    
    dialog.show();
    
    // Initialize simple calendar with delay to ensure DOM is ready
    setTimeout(() => {
        initialize_simple_calendar();
    }, 300);
}

let current_date = new Date();
let calendar_events = {};

function initialize_simple_calendar() {
    console.log('Initializing simple calendar');
    load_calendar_events();
}

function load_calendar_events() {
    let start_date = new Date(current_date.getFullYear(), current_date.getMonth(), 1);
    let end_date = new Date(current_date.getFullYear(), current_date.getMonth() + 1, 0);
    
    console.log('Loading events for:', start_date, 'to', end_date);
    
    frappe.call({
        method: 'slurpup.api.calendar.get_events',
        args: {
            start: moment(start_date).format('YYYY-MM-DD'),
            end: moment(end_date).format('YYYY-MM-DD')
        },
        callback: function(r) {
            console.log('Events loaded:', r.message);
            if (r.message) {
                calendar_events = {};
                r.message.forEach(event => {
                    let date_key = event.start;
                    if (!calendar_events[date_key]) {
                        calendar_events[date_key] = [];
                    }
                    calendar_events[date_key].push(event);
                });
                render_calendar();
            } else {
                render_calendar();
            }
        },
        error: function(err) {
            console.error('Error loading events:', err);
            render_calendar();
        }
    });
}

function render_calendar() {
    let container = document.getElementById('simple-calendar-container');
    
    if (!container) {
        console.error('Calendar container not found');
        return;
    }
    
    // Calendar header
    let header_html = `
        <div class="calendar-header">
            <button class="calendar-nav" onclick="navigate_month(-1)">← Previous</button>
            <div class="calendar-title">${get_month_year_string()}</div>
            <button class="calendar-nav" onclick="navigate_month(1)">Next →</button>
        </div>
    `;
    
    // Calendar table
    let calendar_html = `
        <table class="simple-calendar">
            <thead>
                <tr>
                    <th>Sunday</th>
                    <th>Monday</th>
                    <th>Tuesday</th>
                    <th>Wednesday</th>
                    <th>Thursday</th>
                    <th>Friday</th>
                    <th>Saturday</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    // Get calendar days
    let first_day = new Date(current_date.getFullYear(), current_date.getMonth(), 1);
    let last_day = new Date(current_date.getFullYear(), current_date.getMonth() + 1, 0);
    let start_date = new Date(first_day);
    start_date.setDate(start_date.getDate() - first_day.getDay());
    
    let today = new Date();
    let week_count = 0;
    
    while (week_count < 6) {
        calendar_html += '<tr>';
        
        for (let day = 0; day < 7; day++) {
            let cell_date = new Date(start_date);
            cell_date.setDate(start_date.getDate() + (week_count * 7) + day);
            
            let date_string = moment(cell_date).format('YYYY-MM-DD');
            let is_current_month = cell_date.getMonth() === current_date.getMonth();
            let is_today = cell_date.toDateString() === today.toDateString();
            
            let cell_class = '';
            if (is_today) cell_class += ' today';
            
            let events_html = '';
            if (calendar_events[date_string]) {
                calendar_events[date_string].forEach(event => {
                    let event_style = `background-color: ${event.backgroundColor || '#007bff'};`;
                    events_html += `
                        <div class="calendar-event" 
                             style="${event_style}"
                             onclick="handle_event_click('${event.extendedProps.parent}')"
                             draggable="true"
                             ondragstart="handle_drag_start(event, '${event.extendedProps.parent}', '${date_string}')"
                             title="Customer: ${event.extendedProps.customer}\\nDeliveries: ${event.extendedProps.count}\\nPackages: ${event.extendedProps.packages}">
                            ${event.title}
                        </div>
                    `;
                });
            }
            
            calendar_html += `
                <td class="${cell_class}" 
                    ondrop="handle_drop(event, '${date_string}')" 
                    ondragover="handle_drag_over(event)">
                    <div class="calendar-date" style="color: ${is_current_month ? '#333' : '#ccc'}">
                        ${cell_date.getDate()}
                    </div>
                    ${events_html}
                </td>
            `;
        }
        
        calendar_html += '</tr>';
        week_count++;
        
        // Stop if we've passed the current month
        let last_cell_date = new Date(start_date);
        last_cell_date.setDate(start_date.getDate() + (week_count * 7) - 1);
        if (last_cell_date.getMonth() > current_date.getMonth() && week_count > 4) {
            break;
        }
    }
    
    calendar_html += '</tbody></table>';
    
    try {
        container.innerHTML = header_html + calendar_html;
        console.log('Calendar rendered successfully');
    } catch (error) {
        console.error('Error setting calendar HTML:', error);
    }
}

function get_month_year_string() {
    const months = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return `${months[current_date.getMonth()]} ${current_date.getFullYear()}`;
}

function navigate_month(direction) {
    current_date.setMonth(current_date.getMonth() + direction);
    load_calendar_events();
}

function handle_event_click(parent) {
    console.log('Event clicked:', parent);
    frappe.set_route('Form', 'CustomerOrders', parent);
}

let drag_data = {};

function handle_drag_start(event, parent, date) {
    console.log('Drag started:', parent, date);
    drag_data = {
        parent: parent,
        old_date: date
    };
    event.dataTransfer.effectAllowed = 'move';
}

function handle_drag_over(event) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
}

function handle_drop(event, new_date) {
    event.preventDefault();
    
    if (!drag_data.parent) {
        console.log('No drag data available');
        return;
    }
    
    let parent = drag_data.parent;
    let old_date = drag_data.old_date;
    
    console.log('Drop event:', {
        parent: parent,
        old_date: old_date,
        new_date: new_date
    });
    
    // Prevent past dates
    let today = moment().startOf('day');
    let drop_date = moment(new_date).startOf('day');
    
    if (drop_date.isBefore(today)) {
        frappe.msgprint(__('Cannot schedule delivery for past date'));
        return;
    }
    
    // Skip if same date
    if (old_date === new_date) {
        console.log('Same date, skipping update');
        return;
    }
    
    // Update delivery date
    frappe.call({
        method: 'slurpup.api.calendar.update_delivery_date',
        args: {
            parent: parent,
            old_date: old_date,
            new_date: new_date
        },
        callback: function(r) {
            console.log('Update response:', r);
            if (r.message && r.message.success) {
                frappe.show_alert({
                    message: r.message.message,
                    indicator: 'green'
                });
                // Reload calendar
                load_calendar_events();
            } else {
                frappe.msgprint(__('Failed to update delivery date'));
            }
        },
        error: function(err) {
            console.error('Update error:', err);
            frappe.msgprint(__('Error updating delivery date'));
        }
    });
    
    // Clear drag data
    drag_data = {};
}

// Make functions globally available
window.navigate_month = navigate_month;
window.handle_event_click = handle_event_click;
window.handle_drag_start = handle_drag_start;
window.handle_drag_over = handle_drag_over;
window.handle_drop = handle_drop;