globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/validation/commercial-dates.ts
/**
* Parse a date string (YYYY-MM-DD) to a Date object.
* Returns null if the string is empty, null, undefined, or invalid.
*/
function parseDate(value) {
	if (!value || value.trim() === "") return null;
	const d = new Date(value.trim());
	if (isNaN(d.getTime())) return null;
	return d;
}
/**
* Format a date for display in error messages (DD-MM-YYYY).
*/
function formatDate(d) {
	return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
}
/**
* Validate commercial date fields against business rules.
* 
* Rules:
* 1. customer_submission_date >= rfq_received_date (can't submit before receiving)
* 2. expected_award_date >= customer_submission_date (can't win before submitting)
* 3. expected_award_date <= sop_date if sop_date is set (award should be before production starts) — warning only
* 4. All date fields must be valid ISO date strings if provided
* 
* NOTE: Rules only apply when the relevant fields are both provided.
* Empty/null dates are allowed (the field is optional).
*/
function validateCommercialDates(input) {
	const errors = [];
	const rfqReceived = parseDate(input.rfq_received_date);
	const submission = parseDate(input.customer_submission_date);
	const award = parseDate(input.expected_award_date);
	parseDate(input.sop_date);
	if (input.customer_submission_date && input.customer_submission_date.trim() !== "" && !submission) errors.push({
		field: "customer_submission_date",
		message: "Customer Submission Date is not a valid date."
	});
	if (input.expected_award_date && input.expected_award_date.trim() !== "" && !award) errors.push({
		field: "expected_award_date",
		message: "Expected Award Date is not a valid date."
	});
	if (submission && rfqReceived && submission < rfqReceived) errors.push({
		field: "customer_submission_date",
		message: `Customer Submission Date (${formatDate(submission)}) cannot be before RFQ Received Date (${formatDate(rfqReceived)}).`
	});
	if (award && submission && award < submission) errors.push({
		field: "expected_award_date",
		message: `Expected Award Date (${formatDate(award)}) cannot be before Customer Submission Date (${formatDate(submission)}).`
	});
	if (award && rfqReceived && award < rfqReceived) errors.push({
		field: "expected_award_date",
		message: `Expected Award Date (${formatDate(award)}) cannot be before RFQ Received Date (${formatDate(rfqReceived)}).`
	});
	return {
		valid: errors.length === 0,
		errors
	};
}
/**
* Create a user-friendly error message from validation errors.
* Suitable for returning in HTTP responses or displaying in alerts.
*/
function formatValidationErrors(errors) {
	if (errors.length === 0) return "";
	if (errors.length === 1) return errors[0].message;
	return errors.map((e) => `• ${e.message}`).join("\n");
}
//#endregion
export { validateCommercialDates as n, formatValidationErrors as t };
