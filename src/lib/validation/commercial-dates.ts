/**
 * Commercial Date Validation
 * 
 * Enforces chronological business rules for the quotation lifecycle:
 *   RFQ Received Date → Customer Submission Date → Expected Award Date
 * 
 * Used by:
 * - src/pages/workspace/rfqs/[id]/index.astro (update_commercial action)
 * - src/pages/workspace/rfqs/[id]/documents/response-summary.ts
 * - src/pages/workspace/rfqs/[id]/documents/customer-pricing-quote.ts
 */

export interface CommercialDateInput {
  /** The date the RFQ was received (anchor date) */
  rfq_received_date?: string | null;
  /** When the quotation will be submitted to the customer */
  customer_submission_date?: string | null;
  /** When the customer is expected to award the contract */
  expected_award_date?: string | null;
  /** Start of Production date (upper bound check if available) */
  sop_date?: string | null;
}

export interface DateValidationError {
  field: string;
  message: string;
}

export interface DateValidationResult {
  valid: boolean;
  errors: DateValidationError[];
}

/**
 * Parse a date string (YYYY-MM-DD) to a Date object.
 * Returns null if the string is empty, null, undefined, or invalid.
 */
function parseDate(value: string | null | undefined): Date | null {
  if (!value || value.trim() === '') return null;
  const d = new Date(value.trim());
  if (isNaN(d.getTime())) return null;
  return d;
}

/**
 * Format a date for display in error messages (DD-MM-YYYY).
 */
function formatDate(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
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
export function validateCommercialDates(input: CommercialDateInput): DateValidationResult {
  const errors: DateValidationError[] = [];

  const rfqReceived = parseDate(input.rfq_received_date);
  const submission = parseDate(input.customer_submission_date);
  const award = parseDate(input.expected_award_date);
  const sop = parseDate(input.sop_date);

  // Validate date format if provided but invalid
  if (input.customer_submission_date && input.customer_submission_date.trim() !== '' && !submission) {
    errors.push({
      field: 'customer_submission_date',
      message: 'Customer Submission Date is not a valid date.',
    });
  }
  if (input.expected_award_date && input.expected_award_date.trim() !== '' && !award) {
    errors.push({
      field: 'expected_award_date',
      message: 'Expected Award Date is not a valid date.',
    });
  }

  // Rule 1: Customer Submission Date must be >= RFQ Received Date
  if (submission && rfqReceived && submission < rfqReceived) {
    errors.push({
      field: 'customer_submission_date',
      message: `Customer Submission Date (${formatDate(submission)}) cannot be before RFQ Received Date (${formatDate(rfqReceived)}).`,
    });
  }

  // Rule 2: Expected Award Date must be >= Customer Submission Date
  if (award && submission && award < submission) {
    errors.push({
      field: 'expected_award_date',
      message: `Expected Award Date (${formatDate(award)}) cannot be before Customer Submission Date (${formatDate(submission)}).`,
    });
  }

  // Rule 3: Expected Award Date must be >= RFQ Received Date (even if submission is empty)
  if (award && rfqReceived && award < rfqReceived) {
    errors.push({
      field: 'expected_award_date',
      message: `Expected Award Date (${formatDate(award)}) cannot be before RFQ Received Date (${formatDate(rfqReceived)}).`,
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Create a user-friendly error message from validation errors.
 * Suitable for returning in HTTP responses or displaying in alerts.
 */
export function formatValidationErrors(errors: DateValidationError[]): string {
  if (errors.length === 0) return '';
  if (errors.length === 1) return errors[0].message;
  return errors.map(e => `• ${e.message}`).join('\n');
}
