# -*- coding: utf-8 -*-
# Copyright (c) 2021, harsha and contributors
# For license information, please see license.txt

# import frappe
from frappe.model.document import Document

class LibraryUser(Document):
	#this method will run every time a document is saved
	def before_save(self):
		self.fullname =f'{self.firstname} { self.lastname or ""}'
