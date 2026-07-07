// Copyright (c) 2021, harsha and contributors
// For license information, please see license.txt

frappe.ui.form.on('Customers', {
	refresh: function (frm) {
		// Inject Virtual Subscription UI above child table
		if (!frm.__virtual_subscription_panel_added) {
			add_virtual_subscription_ui(frm);
			frm.__virtual_subscription_panel_added = true;
		}

		// Render Google Map
		render_map(frm);
	},

	find: function (frm) {
		let searchAddress = frm.doc.search_address;
		let all_address_data = '';
		if (typeof searchAddress !== "undefined" && searchAddress) {
			frappe.call({
				method: 'slurpup.slurpup.doctype.customers.customers.find_lat_long_from_address',
				args: { search_address: searchAddress },
				callback: (r) => {
					let dicts = r.message;
					if (dicts['success'] == 1) {
						frm.set_value("found_address", dicts['formatted_address']);
						frm.set_value("longitude", dicts['long']);
						frm.set_value("latitude", dicts['lat']);
						frm.set_value("gmap_place_id", dicts['placeid']);
						frm.set_value("gmap_location_type", dicts['location_type']);
						frm.set_value("final_logic", dicts['finalLogic']);
					} else {
						let reason = dicts['finalLogic'];
						let all_address_data = dicts['all_address_data'];
						let text = "Enter idx no if any of the below addresses seems a good match <br>";
						for (let i = 0; i < all_address_data.length; i++) {
							text += i + ")" + all_address_data[i]['formatted_address'] + "<br> ";
						}
						let error_message = reason + "<br>" + text;
						frappe.prompt(
							[{ fieldname: "idx", fieldtype: 'Int', label: error_message, reqd: 0 }],
							function (values) {
								let idx = values['idx'];
								if (idx <= all_address_data.length) {
									let selected_address = all_address_data[idx];
									frm.set_value("found_address", selected_address['formatted_address']);
									frm.set_value("longitude", selected_address['long']);
									frm.set_value("latitude", selected_address['lat']);
									frm.set_value("gmap_place_id", selected_address['placeid']);
									frm.set_value("gmap_location_type", selected_address['location_type']);
									frm.set_value("final_logic", 'manual Select from Dialog');
								}
							},
							'Didnt find a good address match!',
							'Confirm'
						);
					}
				}
			});
		}
	},

	calculate_rate: function (frm) {
		let customer_dist = frm.doc.distance_from_slurpup;
		frappe.call({
			method: 'slurpup.slurpup.doctype.customers.customers.getZapsterRate',
			args: { customer_dist: customer_dist },
			async: false,
			callback: (r) => {
				let dicts = r.message;
				frm.set_value("zapster_rate", dicts['rate']);
			}
		});
	},

	mark: function (frm) {
		let customerLatitude = frm.doc.latitude;
		let customerLongitude = frm.doc.longitude;
		let slurpupLat = '';
		let slurpupLong = '';

		frappe.call({
			method: 'slurpup.slurpup.doctype.customers.customers.getDistanceFromSlurpup',
			args: { customer_lat: customerLatitude, customer_long: customerLongitude },
			async: false,
			callback: (r) => {
				let dicts = r.message;
				frm.set_value("distance_from_slurpup", dicts['distance_m'] / 1000.0);
				slurpupLat = dicts['slurpup_Lat'];
				slurpupLong = dicts['slurpup_Long'];
			}
		});

		frappe.call({
			method: 'slurpup.slurpup.doctype.customers.customers.GenerateGeoJsonCollection',
			args: {
				data: [
					[frm.doc.name, customerLatitude, customerLongitude, 'blue'],
					['Slurpup', slurpupLat, slurpupLong, 'red']
				]
			},
			async: false,
			callback: (r) => {
				frm.set_value('location', JSON.stringify(r.message));
			}
		});
	},

	recentre_map: function (frm) {
		var map = frm.get_field("location").map;
		var location = (frm.doc.location);
		var customer_location = (JSON.parse(location)['features'][0]['geometry']['coordinates']);
		var slurpup_location = (JSON.parse(location)['features'][1]['geometry']['coordinates']);
		var S_latlng = L.latLng({ 'lat': slurpup_location[1], 'lng': slurpup_location[0] });
		var C_latlng = L.latLng({ 'lat': customer_location[1], 'lng': customer_location[0] });
		let bounds = L.latLngBounds([S_latlng, C_latlng]);
		map.flyToBounds(bounds);
	}
});

function render_map(frm) {
	const { latitude, longitude } = frm.doc;
	if (!frm.fields_dict.location) return;

	const wrapper = frm.fields_dict.location.$wrapper;

	if (!latitude || !longitude) {
		wrapper.html(`
			<div style="padding: 15px; border: 1px dashed #ccc; border-radius: 8px; text-align: center; background: #fafafa;">
				<p style="color: #777; font-size: 14px; margin: 0;">
					⚠️ Please enter <b>Latitude</b> and <b>Longitude</b> to preview the location map.
				</p>
			</div>
		`);
		return;
	}

	wrapper.html(`
		<div style="width: 100%; height: 320px; border-radius: 10px; overflow: hidden; position: relative;">
			<div id="map-loading" style="
				position: absolute; top: 0; left: 0; right: 0; bottom: 0;
				display: flex; align-items: center; justify-content: center;
				background: #fafafa; color: #555;
				font-size: 14px; font-weight: 500; z-index: 1;">
				Rendering the map preview...
			</div>
			<iframe
				id="map-frame" width="100%" height="100%" frameborder="0" style="border:0"
				src="https://www.google.com/maps?q=${latitude},${longitude}&hl=en&z=15&output=embed"
				allowfullscreen>
			</iframe>
		</div>
	`);

	const iframe = wrapper.find('#map-frame');
	const loader = wrapper.find('#map-loading');
	iframe.on('load', () => {
		loader.fadeOut(400, () => loader.remove());
	});
}

/* -------------------------------------------------------------
   DARK-MODE READY VIRTUAL SUBSCRIPTION SECTION (v14 compatible)
   Enhanced UI/UX with proper field controls
   ------------------------------------------------------------- */

function add_virtual_subscription_ui(frm) {
	const html = `
	<details id="vs_section" class="vs-section" open style="margin-bottom: 16px;">
		<summary class="vs-summary">
			<span class="vs-title">📦 Subscription Row Creator</span>
			<span id="vs_summary_status" class="vs-status-badge"></span>
		</summary>

		<div id="vs_body" class="vs-body">
			<!-- Products Multi-Select with Search -->
			<div class="vs-row">
				<div class="vs-field vs-field-products">
					<label class="control-label">
						Products <span class="vs-required">*</span>
						<span class="vs-badge" id="vs_products_count">0 selected</span>
					</label>
					<div class="vs-multiselect-wrapper">
						<input 
							type="text" 
							id="vs_products_search" 
							class="form-control vs-search-input" 
							placeholder="🔍 Type to search products..."
							autocomplete="off"
						/>
						<div class="vs-selected-items" id="vs_products_selected"></div>
						<div class="vs-dropdown" id="vs_products_dropdown" style="display:none;">
							<div class="vs-dropdown-items" id="vs_products_list"></div>
						</div>
					</div>
				</div>
			</div>
			<!-- Packets, Units & Quantity -->
			<div class="vs-row vs-bottom-row ">
				<div class="vs-field">
					<label class="control-label">Units</label>
					<input id="vs_units" class="form-control" type="text" placeholder="e.g., kg, liters" />
				</div>
				<div class="vs-field">
					<label class="control-label">
						Packets
						<span class="vs-checkmark" id="vs_packets_check"></span>
					</label>
					<div class="vs-select-wrapper">
						<input 
							type="text" 
							id="vs_packets_input" 
							class="form-control vs-autocomplete-input" 
							placeholder="🔍 Search packets..."
							autocomplete="off"
						/>
						<div class="vs-dropdown vs-dropdown-single" id="vs_packets_dropdown" style="display:none;">
							<div class="vs-dropdown-items" id="vs_packets_list"></div>
						</div>
					</div>
				</div>

				

				<div class="vs-field">
					<label class="control-label">Quantity</label>
					<input id="vs_quantity" class="form-control" type="number" min="0" step="0.01" placeholder="e.g., 1.5" />
				</div>
			</div>
			<!-- Week(s) and Delivery Day(s) -->
			<div class="vs-row vs-bottom-row">
				<div class="vs-field">
					<label class="control-label">
						Week(s) <span class="vs-required">*</span>
						<span class="vs-badge" id="vs_weeks_count">0 selected</span>
					</label>
					<div class="vs-multiselect-box" id="vs_weeks_box">
						<div class="vs-info-text">Click options to select/deselect</div>
					</div>
				</div>

				<div class="vs-field">
					<label class="control-label">
						Delivery Day(s) <span class="vs-required">*</span>
						<span class="vs-badge" id="vs_days_count">0 selected</span>
					</label>
					<div class="vs-multiselect-box" id="vs_days_box">
						<div class="vs-info-text">Click days to select/deselect</div>
					</div>
				</div>
			</div>

		

			<!-- Action Buttons -->
			<div class="vs-actions">
				<button class="btn btn-primary btn-sm" id="vs_add_btn">
					<svg class="icon icon-sm" style="width: 14px; height: 14px; margin-right: 4px;">
						<use href="#icon-add"></use>
					</svg>
					Add Rows
				</button>
				<button class="btn btn-default btn-sm" id="vs_clear_btn">
					<svg class="icon icon-sm" style="width: 14px; height: 14px; margin-right: 4px;">
						<use href="#icon-refresh"></use>
					</svg>
					Clear All
				</button>
				<span id="vs_status" class="vs-status-text"></span>
			</div>
		</div>
	</details>
	`;

	const $wrapper = $(frm.fields_dict.subscription_info.wrapper);
	$wrapper.before(html);

	apply_vs_styles();
	
	// Initialize the control system
	init_virtual_subscription_controls(frm);
}

/* ---------- CSS STYLES ---------- */
function apply_vs_styles() {
	const style = `
	<style>
		/* Base container */
		.vs-section {
			border: 1px solid var(--border-color, #d1d8dd);
			border-radius: 8px;
			background: var(--card-bg, #ffffff);
			box-shadow: 0 1px 2px rgba(0,0,0,0.05);
			transition: all 0.2s ease;
		}
		
		.vs-section[open] {
			box-shadow: 0 2px 8px rgba(0,0,0,0.08);
		}
		
		html.dark .vs-section,
		html[data-theme="dark"] .vs-section {
			background: #1c1c1e;
			border-color: #333;
			box-shadow: 0 1px 2px rgba(0,0,0,0.2);
		}

		.vs-summary {
			padding: 12px 16px;
			cursor: pointer;
			font-weight: 600;
			font-size: 14px;
			border-bottom: 1px solid var(--border-color, #d1d8dd);
			background: var(--bg-light-gray, #f8f9fa);
			display: flex;
			align-items: center;
			justify-content: space-between;
			user-select: none;
			transition: background 0.2s ease;
		}
		
		.vs-summary:hover {
			background: var(--bg-gray, #f0f2f5);
		}
		
		html.dark .vs-summary,
		html[data-theme="dark"] .vs-summary {
			background: #2c2c2e;
			color: #f0f0f0;
			border-color: #444;
		}
		
		html.dark .vs-summary:hover,
		html[data-theme="dark"] .vs-summary:hover {
			background: #3a3a3c;
		}

		.vs-title {
			display: flex;
			align-items: center;
			gap: 8px;
		}

		.vs-status-badge {
			font-size: 12px;
			color: var(--text-muted);
			font-weight: 500;
			padding: 2px 10px;
			border-radius: 12px;
			background: var(--bg-green-light, #e8f5e9);
			color: var(--success-color, #2e7d32);
		}
		
		html.dark .vs-status-badge,
		html[data-theme="dark"] .vs-status-badge {
			background: rgba(76, 175, 80, 0.2);
			color: #66bb6a;
		}

		.vs-body {
			padding: 20px;
		}

		.vs-row {
			display: flex;
			flex-wrap: wrap;
			gap: 16px;
			margin-bottom: 16px;
		}

		.vs-field {
			flex: 1;
			min-width: 200px;
			display: flex;
			flex-direction: column;
		}
		
		.vs-field-products {
			flex: 1 1 100%;
		}

		.vs-field label {
			margin-bottom: 6px;
			font-weight: 500;
			font-size: 13px;
			display: flex;
			align-items: center;
			gap: 6px;
			color: var(--text-color, #1f272e);
		}
		
		html.dark .vs-field label,
		html[data-theme="dark"] .vs-field label {
			color: #f0f0f0;
		}

		.vs-required {
			color: #d32f2f;
			font-weight: 700;
		}

		.vs-badge {
			font-size: 11px;
			padding: 2px 8px;
			border-radius: 10px;
			background: var(--primary-color, #2490ef);
			color: white;
			font-weight: 600;
			margin-left: auto;
		}

		.vs-checkmark {
			color: #4caf50;
			font-size: 16px;
			font-weight: 700;
			margin-left: auto;
			display: none;
		}
		
		.vs-checkmark.active {
			display: inline;
		}

		/* Multi-select wrapper */
		.vs-multiselect-wrapper {
			position: relative;
		}

		.vs-search-input {
			height: 36px;
			border-radius: 6px;
			border: 1px solid var(--border-color, #d1d8dd);
			padding: 8px 12px;
			font-size: 13px;
			transition: all 0.2s ease;
		}
		
		.vs-search-input:focus {
			border-color: var(--primary-color, #2490ef);
			box-shadow: 0 0 0 3px rgba(36, 144, 239, 0.1);
			outline: none;
		}
		
		html.dark .vs-search-input,
		html[data-theme="dark"] .vs-search-input {
			background: #1a1a1a;
			color: #f0f0f0;
			border-color: #444;
		}
		
		html.dark .vs-search-input:focus,
		html[data-theme="dark"] .vs-search-input:focus {
			border-color: #2490ef;
			background: #252525;
		}

		.vs-selected-items {
			display: flex;
			flex-wrap: wrap;
			gap: 6px;
			margin-top: 8px;
			min-height: 32px;
		}

		.vs-tag {
			display: inline-flex;
			align-items: center;
			gap: 6px;
			padding: 4px 10px;
			background: var(--primary-color, #2490ef);
			color: white;
			border-radius: 4px;
			font-size: 12px;
			font-weight: 500;
			transition: all 0.2s ease;
		}
		
		.vs-tag:hover {
			background: var(--primary-dark, #1976d2);
		}

		.vs-tag-remove {
			cursor: pointer;
			font-size: 16px;
			line-height: 1;
			opacity: 0.8;
			transition: opacity 0.2s ease;
		}
		
		.vs-tag-remove:hover {
			opacity: 1;
		}

		/* Dropdown */
		.vs-dropdown {
			position: absolute;
			top: 100%;
			left: 0;
			right: 0;
			margin-top: 4px;
			background: var(--card-bg, white);
			border: 1px solid var(--border-color, #d1d8dd);
			border-radius: 6px;
			box-shadow: 0 4px 12px rgba(0,0,0,0.15);
			max-height: 280px;
			overflow-y: auto;
			z-index: 1000;
			animation: dropdown-fade-in 0.15s ease;
		}
		
		html.dark .vs-dropdown,
		html[data-theme="dark"] .vs-dropdown {
			background: #1a1a1a;
			border-color: #444;
			box-shadow: 0 4px 12px rgba(0,0,0,0.4);
		}

		@keyframes dropdown-fade-in {
			from {
				opacity: 0;
				transform: translateY(-4px);
			}
			to {
				opacity: 1;
				transform: translateY(0);
			}
		}

		.vs-dropdown-items {
			padding: 4px 0;
		}

		.vs-dropdown-item {
			padding: 10px 14px;
			cursor: pointer;
			font-size: 13px;
			transition: background 0.15s ease;
			display: flex;
			align-items: center;
			gap: 8px;
		}
		
		.vs-dropdown-item:hover {
			background: var(--bg-light-gray, #f8f9fa);
		}
		
		.vs-dropdown-item.selected {
			background: rgba(36, 144, 239, 0.1);
			color: var(--primary-color, #2490ef);
			font-weight: 500;
		}
		
		.vs-dropdown-item.selected::before {
			content: "✓";
			font-weight: 700;
		}
		
		html.dark .vs-dropdown-item,
		html[data-theme="dark"] .vs-dropdown-item {
			color: #f0f0f0;
		}
		
		html.dark .vs-dropdown-item:hover,
		html[data-theme="dark"] .vs-dropdown-item:hover {
			background: #2a2a2a;
		}
		
		html.dark .vs-dropdown-item.selected,
		html[data-theme="dark"] .vs-dropdown-item.selected {
			background: rgba(36, 144, 239, 0.2);
			color: #5ca7ff;
		}

		.vs-dropdown-empty {
			padding: 20px;
			text-align: center;
			color: var(--text-muted, #8d99a6);
			font-size: 13px;
		}

		/* Single select (Packets) */
		.vs-select-wrapper {
			position: relative;
		}

		.vs-autocomplete-input {
			height: 36px;
			border-radius: 6px;
			border: 1px solid var(--border-color, #d1d8dd);
			padding: 8px 12px;
			font-size: 13px;
			transition: all 0.2s ease;
		}
		
		.vs-autocomplete-input:focus {
			border-color: var(--primary-color, #2490ef);
			box-shadow: 0 0 0 3px rgba(36, 144, 239, 0.1);
			outline: none;
		}
		
		html.dark .vs-autocomplete-input,
		html[data-theme="dark"] .vs-autocomplete-input {
			background: #1a1a1a;
			color: #f0f0f0;
			border-color: #444;
		}
		
		html.dark .vs-autocomplete-input:focus,
		html[data-theme="dark"] .vs-autocomplete-input:focus {
			border-color: #2490ef;
			background: #252525;
		}

		.vs-dropdown-single {
			max-height: 240px;
		}

		/* Multi-select boxes (weeks/days) */
		.vs-field select[multiple] {
			height: 150px;
			padding: 6px;
			border-radius: 6px;
			border: 1px solid var(--border-color, #d1d8dd);
			background: white;
			color: #1f272e;
			font-size: 13px;
			transition: border-color 0.2s ease;
		}
		
		.vs-field select[multiple]:focus {
			border-color: var(--primary-color, #2490ef);
			box-shadow: 0 0 0 3px rgba(36, 144, 239, 0.1);
			outline: none;
		}
		
		html.dark .vs-field select[multiple],
		html[data-theme="dark"] .vs-field select[multiple] {
			background: #1a1a1a;
			color: #f0f0f0;
			border-color: #444;
		}
		
		html.dark .vs-field select[multiple] option,
		html[data-theme="dark"] .vs-field select[multiple] option {
			background: #1a1a1a;
			color: #f0f0f0;
			padding: 6px 10px;
		}
		
		html.dark .vs-field select[multiple] option:checked,
		html[data-theme="dark"] .vs-field select[multiple] option:checked {
			background: linear-gradient(0deg, #2490ef 0%, #2490ef 100%);
			color: white;
		}
		
		html.dark .vs-field select[multiple] option:hover,
		html[data-theme="dark"] .vs-field select[multiple] option:hover {
			background: #2a2a2a;
		}

		/* Custom multi-select boxes for weeks and days */
		.vs-multiselect-box {
			border: 1px solid var(--border-color, #d1d8dd);
			border-radius: 6px;
			background: white;
			padding: 10px;
			min-height: 150px;
			max-height: 200px;
			overflow-y: auto;
			display: flex;
			flex-wrap: wrap;
			gap: 8px;
			align-content: flex-start;
			transition: all 0.2s ease;
		}
		
		.vs-multiselect-box:hover {
			border-color: var(--primary-color, #2490ef);
		}
		
		html.dark .vs-multiselect-box,
		html[data-theme="dark"] .vs-multiselect-box {
			background: #1a1a1a;
			border-color: #444;
		}

		.vs-info-text {
			width: 100%;
			text-align: center;
			color: var(--text-muted, #8d99a6);
			font-size: 12px;
			font-style: italic;
			padding: 4px 0;
		}

		.vs-option-chip {
			display: inline-flex;
			align-items: center;
			padding: 8px 14px;
			background: var(--bg-light-gray, #f8f9fa);
			border: 1px solid var(--border-color, #d1d8dd);
			border-radius: 6px;
			cursor: pointer;
			font-size: 13px;
			font-weight: 500;
			color: var(--text-color, #1f272e);
			transition: all 0.2s ease;
			user-select: none;
		}
		
		.vs-option-chip:hover {
			background: var(--bg-gray, #e9ecef);
			border-color: var(--primary-color, #2490ef);
			transform: translateY(-1px);
			box-shadow: 0 2px 4px rgba(0,0,0,0.1);
		}
		
		.vs-option-chip.selected {
			background: var(--primary-color, #2490ef);
			color: white;
			border-color: var(--primary-color, #2490ef);
			font-weight: 600;
		}
		
		.vs-option-chip.selected::before {
			content: "✓ ";
			margin-right: 4px;
		}
		
		.vs-option-chip.selected:hover {
			background: var(--primary-dark, #1976d2);
			border-color: var(--primary-dark, #1976d2);
		}
		
		.vs-option-chip.disabled {
			opacity: 0.5;
			cursor: not-allowed;
			pointer-events: none;
		}
		
		html.dark .vs-option-chip,
		html[data-theme="dark"] .vs-option-chip {
			background: #2a2a2a;
			border-color: #444;
			color: #f0f0f0;
		}
		
		html.dark .vs-option-chip:hover,
		html[data-theme="dark"] .vs-option-chip:hover {
			background: #333;
			border-color: #2490ef;
		}
		
		html.dark .vs-option-chip.selected,
		html[data-theme="dark"] .vs-option-chip.selected {
			background: #2490ef;
			color: white;
			border-color: #2490ef;
		}
		
		html.dark .vs-option-chip.selected:hover,
		html[data-theme="dark"] .vs-option-chip.selected:hover {
			background: #1976d2;
			border-color: #1976d2;
		}

		/* Regular inputs */
		.vs-field input[type="text"],
		.vs-field input[type="number"] {
			height: 36px;
			border-radius: 6px;
			border: 1px solid var(--border-color, #d1d8dd);
			padding: 8px 12px;
			font-size: 13px;
			transition: all 0.2s ease;
		}
		
		.vs-field input:focus {
			border-color: var(--primary-color, #2490ef);
			box-shadow: 0 0 0 3px rgba(36, 144, 239, 0.1);
			outline: none;
		}
		
		html.dark .vs-field input,
		html[data-theme="dark"] .vs-field input {
			background: #1a1a1a;
			color: #f0f0f0;
			border-color: #444;
		}
		
		html.dark .vs-field input::placeholder,
		html[data-theme="dark"] .vs-field input::placeholder {
			color: #666;
		}
		
		html.dark .vs-field input:focus,
		html[data-theme="dark"] .vs-field input:focus {
			border-color: #2490ef;
			background: #252525;
		}

		/* Actions */
		.vs-actions {
			display: flex;
			align-items: center;
			gap: 10px;
			padding-top: 8px;
			border-top: 1px solid var(--border-color, #d1d8dd);
			margin-top: 8px;
		}
		
		html.dark .vs-actions,
		html[data-theme="dark"] .vs-actions {
			border-color: #333;
		}

		.vs-status-text {
			color: var(--text-muted, #8d99a6);
			font-size: 12px;
			font-weight: 500;
		}

		/* Responsive */
		@media (max-width: 768px) {
			.vs-row {
				flex-direction: column;
			}
			.vs-field {
				min-width: 100%;
			}
		}
	</style>`;
	$('head').append(style);
}

/* ---------- INITIALIZATION ---------- */

let vs_state = {
	products_data: [],
	packets_data: [],
	selected_products: [],
	selected_packet: null,
	selected_weeks: [],
	selected_days: [],
	weeks_options: ['All Weeks', 'Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5'],
	days_options: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
};

function init_virtual_subscription_controls(frm) {
	// Load data
	load_products_data();
	load_packets_data();

	// Initialize weeks and days
	render_weeks_options();
	render_days_options();

	// Products multi-select with search
	$('#vs_products_search').on('input', function() {
		const query = $(this).val().trim().toLowerCase();
		render_products_dropdown(query);
		$('#vs_products_dropdown').show();
	});

	$('#vs_products_search').on('focus', function() {
		render_products_dropdown($('#vs_products_search').val().trim().toLowerCase());
		$('#vs_products_dropdown').show();
	});

	// Packets single-select with search
	$('#vs_packets_input').on('input', function() {
		const query = $(this).val().trim().toLowerCase();
		render_packets_dropdown(query);
		$('#vs_packets_dropdown').show();
	});

	$('#vs_packets_input').on('focus', function() {
		render_packets_dropdown($('#vs_packets_input').val().trim().toLowerCase());
		$('#vs_packets_dropdown').show();
	});

	// Close dropdowns when clicking outside
	$(document).on('click', function(e) {
		if (!$(e.target).closest('.vs-multiselect-wrapper, .vs-select-wrapper').length) {
			$('.vs-dropdown').hide();
		}
	});

	// Action buttons
	$('#vs_add_btn').on('click', () => handle_add_click(frm));
	$('#vs_clear_btn').on('click', () => clear_virtual_inputs(frm));

	// Initial state
	update_field_checkmarks();
}

/* ---------- DATA LOADING ---------- */

function load_products_data() {
	$('#vs_status').text('Loading products...');
	frappe.call({
		method: 'frappe.client.get_list',
		args: {
			doctype: 'Items',
			fields: ['name'],
			filters: { enabled: 1 },
			order_by: 'name asc',
			limit_page_length: 0
		},
		callback: function (r) {
			vs_state.products_data = (r.message || []).map(item => item.name);
			$('#vs_status').text(`${vs_state.products_data.length} products loaded`);
			render_products_dropdown('');
		},
		error: function() {
			$('#vs_status').text('Error loading products');
			frappe.msgprint('Failed to load products. Please refresh the page.');
		}
	});
}

function load_packets_data() {
	frappe.call({
		method: 'frappe.client.get_list',
		args: {
			doctype: 'PackagingTypes',
			fields: ['name'],
			order_by: 'name asc',
			limit_page_length: 0
		},
		callback: function (r) {
			vs_state.packets_data = (r.message || []).map(item => item.name);
			render_packets_dropdown('');
		}
	});
}

/* ---------- PRODUCTS MULTI-SELECT ---------- */

function render_weeks_options() {
	const $container = $('#vs_weeks_box');
	let html = '';
	
	vs_state.weeks_options.forEach(week => {
		const isSelected = vs_state.selected_weeks.includes(week);
		const selectedClass = isSelected ? 'selected' : '';
		html += `<div class="vs-option-chip ${selectedClass}" data-value="${frappe.utils.escape_html(week)}">
			${frappe.utils.escape_html(week)}
		</div>`;
	});
	
	$container.html(html);
	
	// Bind click events
	$container.find('.vs-option-chip').on('click', function() {
		const week = $(this).data('value');
		toggle_week_selection(week);
	});
}

function toggle_week_selection(week) {
	const index = vs_state.selected_weeks.indexOf(week);
	
	if (index > -1) {
		// Remove from selection
		vs_state.selected_weeks.splice(index, 1);
	} else {
		// Add to selection - handle "All Weeks" logic
		if (week === 'All Weeks') {
			// If selecting "All Weeks", clear all other weeks
			vs_state.selected_weeks = ['All Weeks'];
		} else {
			// If selecting a specific week, remove "All Weeks" if present
			const allWeeksIndex = vs_state.selected_weeks.indexOf('All Weeks');
			if (allWeeksIndex > -1) {
				vs_state.selected_weeks.splice(allWeeksIndex, 1);
			}
			vs_state.selected_weeks.push(week);
		}
	}
	
	render_weeks_options();
	apply_weeks_disabled_state();
	update_field_checkmarks();
}

function apply_weeks_disabled_state() {
	const hasAllWeeks = vs_state.selected_weeks.includes('All Weeks');
	const hasSpecificWeeks = vs_state.selected_weeks.some(w => w !== 'All Weeks');
	
	// Disable "All Weeks" if specific weeks are selected
	if (hasSpecificWeeks) {
		$('#vs_weeks_box .vs-option-chip[data-value="All Weeks"]').addClass('disabled');
	} else {
		$('#vs_weeks_box .vs-option-chip[data-value="All Weeks"]').removeClass('disabled');
	}
	
	// Disable specific weeks if "All Weeks" is selected
	if (hasAllWeeks) {
		$('#vs_weeks_box .vs-option-chip').each(function() {
			if ($(this).data('value') !== 'All Weeks') {
				$(this).addClass('disabled');
			}
		});
	} else {
		$('#vs_weeks_box .vs-option-chip').each(function() {
			if ($(this).data('value') !== 'All Weeks') {
				$(this).removeClass('disabled');
			}
		});
	}
}

function render_days_options() {
	const $container = $('#vs_days_box');
	let html = '';
	
	vs_state.days_options.forEach(day => {
		const isSelected = vs_state.selected_days.includes(day);
		const selectedClass = isSelected ? 'selected' : '';
		html += `<div class="vs-option-chip ${selectedClass}" data-value="${frappe.utils.escape_html(day)}">
			${frappe.utils.escape_html(day)}
		</div>`;
	});
	
	$container.html(html);
	
	// Bind click events
	$container.find('.vs-option-chip').on('click', function() {
		const day = $(this).data('value');
		toggle_day_selection(day);
	});
}

function toggle_day_selection(day) {
	const index = vs_state.selected_days.indexOf(day);
	
	if (index > -1) {
		// Remove from selection
		vs_state.selected_days.splice(index, 1);
	} else {
		// Add to selection
		vs_state.selected_days.push(day);
	}
	
	render_days_options();
	update_field_checkmarks();
}

/* ---------- PRODUCTS MULTI-SELECT ---------- */

function render_products_dropdown(query) {
	const filtered = vs_state.products_data.filter(product => 
		product.toLowerCase().includes(query)
	);

	const $dropdown = $('#vs_products_list');
	
	if (filtered.length === 0) {
		$dropdown.html('<div class="vs-dropdown-empty">No products found</div>');
		return;
	}

	let html = '';
	filtered.forEach(product => {
		const isSelected = vs_state.selected_products.includes(product);
		const selectedClass = isSelected ? 'selected' : '';
		html += `<div class="vs-dropdown-item ${selectedClass}" data-value="${frappe.utils.escape_html(product)}">
			${frappe.utils.escape_html(product)}
		</div>`;
	});

	$dropdown.html(html);

	// Bind click events
	$dropdown.find('.vs-dropdown-item').on('click', function() {
		const product = $(this).data('value');
		toggle_product_selection(product);
	});
}

function toggle_product_selection(product) {
	const index = vs_state.selected_products.indexOf(product);
	
	if (index > -1) {
		// Remove from selection
		vs_state.selected_products.splice(index, 1);
	} else {
		// Add to selection
		vs_state.selected_products.push(product);
	}

	render_selected_products();
	render_products_dropdown($('#vs_products_search').val().trim().toLowerCase());
	update_field_checkmarks();
}

function render_selected_products() {
	const $container = $('#vs_products_selected');
	
	if (vs_state.selected_products.length === 0) {
		$container.html('<div style="color: var(--text-muted); font-size: 12px; padding: 6px 0;">No products selected</div>');
		$('#vs_products_count').text('0 selected');
		return;
	}

	let html = '';
	vs_state.selected_products.forEach(product => {
		html += `
			<div class="vs-tag" data-value="${frappe.utils.escape_html(product)}">
				<span>${frappe.utils.escape_html(product)}</span>
				<span class="vs-tag-remove">×</span>
			</div>
		`;
	});

	$container.html(html);
	$('#vs_products_count').text(`${vs_state.selected_products.length} selected`);

	// Bind remove events
	$container.find('.vs-tag-remove').on('click', function(e) {
		e.stopPropagation();
		const product = $(this).closest('.vs-tag').data('value');
		toggle_product_selection(product);
	});
}

/* ---------- PACKETS SINGLE-SELECT ---------- */

function render_packets_dropdown(query) {
	const filtered = vs_state.packets_data.filter(packet => 
		packet.toLowerCase().includes(query)
	);

	const $dropdown = $('#vs_packets_list');
	
	if (filtered.length === 0) {
		$dropdown.html('<div class="vs-dropdown-empty">No packets found</div>');
		return;
	}

	let html = '';
	filtered.forEach(packet => {
		const isSelected = vs_state.selected_packet === packet;
		const selectedClass = isSelected ? 'selected' : '';
		html += `<div class="vs-dropdown-item ${selectedClass}" data-value="${frappe.utils.escape_html(packet)}">
			${frappe.utils.escape_html(packet)}
		</div>`;
	});

	$dropdown.html(html);

	// Bind click events
	$dropdown.find('.vs-dropdown-item').on('click', function() {
		const packet = $(this).data('value');
		select_packet(packet);
	});
}

function select_packet(packet) {
	vs_state.selected_packet = packet;
	$('#vs_packets_input').val(packet);
	$('#vs_packets_dropdown').hide();
	update_field_checkmarks();
}

/* ---------- FIELD VALIDATION & CHECKMARKS ---------- */

function update_field_checkmarks() {
	// Products
	if (vs_state.selected_products.length > 0) {
		$('#vs_products_count').parent().addClass('has-selection');
	} else {
		$('#vs_products_count').parent().removeClass('has-selection');
	}

	// Weeks
	const weeksCount = vs_state.selected_weeks.length;
	$('#vs_weeks_count').text(`${weeksCount} selected`);
	if (weeksCount > 0) {
		$('#vs_weeks_count').css('display', 'inline-block');
	} else {
		$('#vs_weeks_count').css('display', 'inline-block');
	}

	// Days
	const daysCount = vs_state.selected_days.length;
	$('#vs_days_count').text(`${daysCount} selected`);
	if (daysCount > 0) {
		$('#vs_days_count').css('display', 'inline-block');
	} else {
		$('#vs_days_count').css('display', 'inline-block');
	}

	// Packets
	if (vs_state.selected_packet) {
		$('#vs_packets_check').addClass('active').text('✓');
	} else {
		$('#vs_packets_check').removeClass('active').text('');
	}
}

/* ---------- CLEAR FUNCTION ---------- */

function clear_virtual_inputs(frm) {
	// Clear products
	vs_state.selected_products = [];
	render_selected_products();
	$('#vs_products_search').val('');

	// Clear weeks and days
	vs_state.selected_weeks = [];
	vs_state.selected_days = [];
	render_weeks_options();
	render_days_options();

	// Clear packets
	vs_state.selected_packet = null;
	$('#vs_packets_input').val('');

	// Clear units and quantity
	$('#vs_units').val('');
	$('#vs_quantity').val('');

	// Hide dropdowns
	$('.vs-dropdown').hide();

	// Update UI
	update_field_checkmarks();
	$('#vs_status').text('All fields cleared');
	$('#vs_summary_status').text('');

	// Small success feedback
	frappe.show_alert({
		message: __('All fields cleared'),
		indicator: 'blue'
	}, 2);
}

/* ---------- ADD ROWS FUNCTION ---------- */

function handle_add_click(frm) {
	const products = vs_state.selected_products;
	const units = $('#vs_units').val() || '';
	const quantity = $('#vs_quantity').val() || '';
	const packets = vs_state.selected_packet || '';
	const weeks = vs_state.selected_weeks;
	const days = vs_state.selected_days;

	// Validation
	if (products.length === 0) {
		frappe.msgprint({
			title: __('Required Field'),
			message: __('Please select at least one product'),
			indicator: 'orange'
		});
		$('#vs_products_search').focus();
		return;
	}

	if (weeks.length === 0) {
		frappe.msgprint({
			title: __('Required Field'),
			message: __('Please select at least one week'),
			indicator: 'orange'
		});
		return;
	}

	if (days.length === 0) {
		frappe.msgprint({
			title: __('Required Field'),
			message: __('Please select at least one delivery day'),
			indicator: 'orange'
		});
		return;
	}

	// Build rows
	const hasAll = weeks.indexOf('All Weeks') !== -1;
	const explicit_weeks = weeks.filter(w => w !== 'All Weeks');
	let planned = [];

	if (hasAll) {
		products.forEach(p => days.forEach(d => {
			planned.push({ 
				product: p, 
				units, 
				quantity, 
				packets, 
				week: 'All Weeks', 
				delivery_day: d 
			});
		}));
	}
	
	if (explicit_weeks.length) {
		products.forEach(p => explicit_weeks.forEach(w => days.forEach(d => {
			planned.push({ 
				product: p, 
				units, 
				quantity, 
				packets, 
				week: w, 
				delivery_day: d 
			});
		})));
	}

	// Add rows to child table
	append_rows_to_child(frm, planned);
}

/* ---------- APPEND ROWS TO CHILD TABLE ---------- */

function append_rows_to_child(frm, planned) {
	if (!planned.length) {
		frappe.msgprint(__('No rows to add.'));
		return;
	}

	planned.forEach(item => {
		let row = frappe.model.add_child(frm.doc, 'Subscription Master', 'subscription_info');
		row.product = item.product;
		row.units = item.units;
		row.quantity = item.quantity;
		row.packets = item.packets;
		row.week = item.week;
		row.delivery_day = item.delivery_day;
	});

	frm.refresh_field('subscription_info');

	// Success feedback
	const msg = `${planned.length} row(s) added successfully`;
	frappe.show_alert({
		message: __(msg),
		indicator: 'green'
	}, 3);
	
	$('#vs_status').text(msg);
	$('#vs_summary_status').text(`✓ ${planned.length} Added`);

	// Clear inputs after successful add
	clear_virtual_inputs(frm);
}