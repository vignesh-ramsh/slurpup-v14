// Copyright (c) 2026
// Automatically render the Default Email Template when opening
// the Email Composer for a document.
//
// Frappe Version: 14.x

(() => {
	"use strict";

	// Make sure Frappe's CommunicationComposer is already loaded.
	if (!frappe.views || !frappe.views.CommunicationComposer) {
		console.error(
			"[Default Email Template] CommunicationComposer is not available."
		);
		return;
	}

	const CommunicationComposer = frappe.views.CommunicationComposer.prototype;

	// Prevent the patch from being applied more than once.
	if (CommunicationComposer.__default_email_template_patched) {
		return;
	}

	CommunicationComposer.__default_email_template_patched = true;

	/**
	 * Render an Email Template against the current document.
	 *
	 * This uses the same Frappe API that the standard
	 * "Add Template" button uses.
	 */
	CommunicationComposer.apply_default_email_template = async function (
		template_name
	) {
		if (!template_name || !this.doc) {
			return;
		}

		try {
			const response = await frappe.call({
				method:
					"frappe.email.doctype.email_template.email_template.get_email_template",

				args: {
					template_name: template_name,
					doc: this.doc,
					_lang: this.dialog.get_value("language_sel"),
				},
			});

			if (!response.message) {
				return;
			}

			const template = response.message;

			const content_field = this.dialog.fields_dict.content;
			const subject_field = this.dialog.fields_dict.subject;

			/*
			 * Preserve any existing content.
			 *
			 * This follows the same behavior as Frappe's
			 * "Add Template" action:
			 *
			 *     template.message + existing content
			 */
			const existing_content = content_field.get_value() || "";

			const content = existing_content
				? `${template.message}<br>${existing_content}`
				: template.message;

			// Apply rendered subject.
			await subject_field.set_value(template.subject || "");

			// Apply rendered message.
			await content_field.set_value(content);

			console.log(
				`[Default Email Template] Applied template "${template_name}" to ${this.doc.doctype} ${this.doc.name}`
			);
		} catch (error) {
			console.error(
				"[Default Email Template] Failed to render email template:",
				error
			);
		}
	};

	/**
	 * Keep Frappe's original set_values() behavior,
	 * then automatically render the selected default template.
	 */
	const original_set_values = CommunicationComposer.set_values;

	CommunicationComposer.set_values = async function () {
		// Execute the original Frappe implementation first.
		await original_set_values.apply(this, arguments);

		/*
		 * Do NOT automatically apply the default template when:
		 *
		 * 1. There is no document.
		 * 2. This is a reply.
		 * 3. Existing user/draft content already exists.
		 * 4. The DocType has no default email template.
		 */
		if (!this.frm) {
			return;
		}

		if (this.is_a_reply) {
			return;
		}

		if (this.content_set) {
			return;
		}

		const template_name =
			this.frm.meta && this.frm.meta.default_email_template;

		if (!template_name) {
			return;
		}

		/*
		 * The original Frappe set_values() has already selected
		 * the default template in the Email Template field.
		 *
		 * Now actually render it.
		 */
		await this.apply_default_email_template(template_name);
	};
})();