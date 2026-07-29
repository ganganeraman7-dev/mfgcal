import { describe, it, expect } from 'vitest';
import { validateCommercialDates, formatValidationErrors, type CommercialDateInput, type DateValidationResult } from '../src/lib/validation/commercial-dates';

describe('validateCommercialDates', () => {
  // ============================================================
  // VALID CASES — should pass validation
  // ============================================================

  describe('valid date combinations', () => {
    it('allows all dates empty/null', () => {
      const result = validateCommercialDates({
        rfq_received_date: null,
        customer_submission_date: null,
        expected_award_date: null,
      });
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('allows only rfq_received_date set', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-01',
        customer_submission_date: null,
        expected_award_date: null,
      });
      expect(result.valid).toBe(true);
    });

    it('allows submission same as rfq received (edge case: same day)', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-01',
        customer_submission_date: '2026-07-01',
        expected_award_date: null,
      });
      expect(result.valid).toBe(true);
    });

    it('allows submission after rfq received', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-01',
        customer_submission_date: '2026-07-15',
        expected_award_date: null,
      });
      expect(result.valid).toBe(true);
    });

    it('allows award same as submission (edge case: same day)', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-01',
        customer_submission_date: '2026-07-15',
        expected_award_date: '2026-07-15',
      });
      expect(result.valid).toBe(true);
    });

    it('allows award after submission (normal case)', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-01',
        customer_submission_date: '2026-07-27',
        expected_award_date: '2026-08-15',
      });
      expect(result.valid).toBe(true);
    });

    it('allows award date when submission is empty (valid: award only needs >= rfq received)', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-01',
        customer_submission_date: null,
        expected_award_date: '2026-08-15',
      });
      expect(result.valid).toBe(true);
    });

    it('allows submission without rfq_received_date (no anchor to validate against)', () => {
      const result = validateCommercialDates({
        rfq_received_date: null,
        customer_submission_date: '2026-07-15',
        expected_award_date: '2026-07-20',
      });
      expect(result.valid).toBe(true);
    });
  });

  // ============================================================
  // INVALID CASES — should fail validation
  // ============================================================

  describe('invalid date combinations', () => {
    it('REJECTS award before submission (the reported bug)', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-01',
        customer_submission_date: '2026-07-27',
        expected_award_date: '2026-07-24',
      });
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(1);
      expect(result.errors.some(e => e.field === 'expected_award_date')).toBe(true);
      expect(result.errors[0].message).toContain('cannot be before Customer Submission Date');
    });

    it('REJECTS submission before rfq received date', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-15',
        customer_submission_date: '2026-07-10',
        expected_award_date: '2026-08-01',
      });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.field === 'customer_submission_date')).toBe(true);
      expect(result.errors[0].message).toContain('cannot be before RFQ Received Date');
    });

    it('REJECTS award before rfq received date (even when submission is empty)', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-15',
        customer_submission_date: null,
        expected_award_date: '2026-07-10',
      });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.field === 'expected_award_date')).toBe(true);
      expect(result.errors[0].message).toContain('cannot be before RFQ Received Date');
    });

    it('REJECTS both submission and award before rfq received (multiple errors)', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-15',
        customer_submission_date: '2026-07-10',
        expected_award_date: '2026-07-08',
      });
      expect(result.valid).toBe(false);
      // Should have errors for both fields
      expect(result.errors.length).toBeGreaterThanOrEqual(2);
      const errorFields = result.errors.map(e => e.field);
      expect(errorFields).toContain('customer_submission_date');
      expect(errorFields).toContain('expected_award_date');
    });

    it('REJECTS invalid date format for submission', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-01',
        customer_submission_date: 'not-a-date',
        expected_award_date: '2026-08-01',
      });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.field === 'customer_submission_date')).toBe(true);
      expect(result.errors[0].message).toContain('not a valid date');
    });

    it('REJECTS invalid date format for award', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-07-01',
        customer_submission_date: '2026-07-15',
        expected_award_date: 'invalid',
      });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.field === 'expected_award_date')).toBe(true);
    });
  });

  // ============================================================
  // EDGE CASES
  // ============================================================

  describe('edge cases', () => {
    it('handles empty strings as null (no validation triggered)', () => {
      const result = validateCommercialDates({
        rfq_received_date: '',
        customer_submission_date: '',
        expected_award_date: '',
      });
      expect(result.valid).toBe(true);
    });

    it('handles undefined fields', () => {
      const result = validateCommercialDates({});
      expect(result.valid).toBe(true);
    });

    it('handles whitespace-only strings', () => {
      const result = validateCommercialDates({
        rfq_received_date: '  ',
        customer_submission_date: '  ',
        expected_award_date: '  ',
      });
      expect(result.valid).toBe(true);
    });

    it('handles year boundary (Dec → Jan)', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2025-12-28',
        customer_submission_date: '2026-01-05',
        expected_award_date: '2026-01-15',
      });
      expect(result.valid).toBe(true);
    });

    it('rejects year boundary violation (Jan submission < Dec received)', () => {
      const result = validateCommercialDates({
        rfq_received_date: '2026-01-15',
        customer_submission_date: '2025-12-28',
        expected_award_date: '2026-02-01',
      });
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.field === 'customer_submission_date')).toBe(true);
    });
  });
});

describe('formatValidationErrors', () => {
  it('returns empty string for no errors', () => {
    expect(formatValidationErrors([])).toBe('');
  });

  it('returns single error without bullet', () => {
    const errors = [{ field: 'expected_award_date', message: 'Cannot be before submission.' }];
    expect(formatValidationErrors(errors)).toBe('Cannot be before submission.');
  });

  it('returns multiple errors with bullets', () => {
    const errors = [
      { field: 'customer_submission_date', message: 'Too early.' },
      { field: 'expected_award_date', message: 'Also too early.' },
    ];
    const result = formatValidationErrors(errors);
    expect(result).toContain('• Too early.');
    expect(result).toContain('• Also too early.');
  });
});
