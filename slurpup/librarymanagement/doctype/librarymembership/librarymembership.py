# -*- coding: utf-8 -*-
# Copyright (c) 2021, harsha and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document

class LibraryMembership(Document):
    # check before submitting this document
    def before_submit(self):
        exists = frappe.db.exists(
            "LibraryMembership",
            {
                "librarymember": self.librarymember,
                # check for submitted documents
                "docstatus": 1,
                # check if the membership's end date is later than this membership's start date
                "to_": (">", self.from_), #doesnt work
            },
        )
        if exists:
            frappe.throw("There is an active membership for this member")