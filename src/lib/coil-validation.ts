/**
 * Real-time physical validation for coil calculators.
 * Validates whether entered dimensions can physically exist before calculation.
 */

export interface ValidationResult {
  valid: boolean;
  message: string;
  hint: string;
  suggestions: string[];
}

const OK: ValidationResult = { valid: true, message: '', hint: '', suggestions: [] };

function fail(message: string, hint: string, suggestions: string[]): ValidationResult {
  return { valid: false, message, hint, suggestions };
}

/** ID Calculator: ID = √(OD² − 4W×1e9/(π×Width×Density)) */
export function validateCoilID(weight: number, od: number, width: number, density: number): ValidationResult {
  if (!weight || !od || !width || !density) return OK; // Not enough data yet
  if (od <= 0 || weight <= 0 || width <= 0 || density <= 0)
    return fail('All values must be positive.', '', ['Check your inputs']);

  const idSq = od * od - 4 * weight * 1e9 / (Math.PI * width * density);
  if (idSq <= 0) {
    return fail(
      'The entered values are physically impossible. For the specified weight and dimensions, the calculated inner diameter would be negative or zero.',
      'The coil cannot physically exist with these inputs.',
      ['Increase OD', 'Reduce Weight', 'Increase Width']
    );
  }
  const id = Math.sqrt(idSq);
  if (id >= od) {
    return fail(
      'Calculated ID would exceed the outer diameter — physically impossible.',
      '',
      ['Increase Weight', 'Reduce OD']
    );
  }
  return { valid: true, message: '', hint: `Estimated ID ≈ ${id.toFixed(0)} mm`, suggestions: [] };
}

/** OD Calculator: OD = √(4W×1e9/(π×Width×Density) + ID²) */
export function validateCoilOD(weight: number, id: number, width: number, density: number): ValidationResult {
  if (!weight || !id || !width || !density) return OK;
  if (id <= 0 || weight <= 0 || width <= 0 || density <= 0)
    return fail('All values must be positive.', '', ['Check your inputs']);

  const od = Math.sqrt(4 * weight * 1e9 / (Math.PI * width * density) + id * id);
  if (!isFinite(od) || od <= 0) {
    return fail(
      'The entered values produce an invalid outer diameter.',
      'The coil cannot physically exist with these inputs.',
      ['Reduce Weight', 'Increase Width']
    );
  }
  if (od <= id) {
    return fail(
      'Calculated OD would be less than or equal to ID — physically impossible.',
      '',
      ['Increase Weight', 'Reduce ID']
    );
  }
  if (od > 3000) {
    return fail(
      'Calculated OD exceeds 3000 mm — unrealistically large for a metal coil.',
      'Typical coil OD ranges from 800–2200 mm.',
      ['Reduce Weight', 'Increase Width', 'Increase ID']
    );
  }
  return { valid: true, message: '', hint: `Estimated OD ≈ ${od.toFixed(0)} mm`, suggestions: [] };
}

/** Thickness: T = W×4e9/(π×(OD²−ID²)×Width×Density) */
export function validateCoilThickness(weight: number, od: number, id: number, width: number, density: number): ValidationResult {
  if (!weight || !od || !id || !width || !density) return OK;
  if (weight <= 0 || od <= 0 || id <= 0 || width <= 0 || density <= 0)
    return fail('All values must be positive.', '', ['Check your inputs']);
  if (id >= od) {
    return fail(
      'Inner diameter must be less than outer diameter.',
      'ID cannot be equal to or greater than OD.',
      ['Reduce ID', 'Increase OD']
    );
  }

  const thickness = weight * 4e9 / (Math.PI * (od * od - id * id) * width * density);
  if (!isFinite(thickness) || thickness <= 0) {
    return fail(
      'The entered values produce an invalid thickness.',
      '',
      ['Verify Weight, OD, and ID values']
    );
  }
  if (thickness < 0.05) {
    return fail(
      `Calculated thickness is ${thickness.toFixed(4)} mm — unrealistically thin for sheet metal.`,
      'Typical strip thickness ranges from 0.1 mm to 25 mm.',
      ['Reduce Weight', 'Increase OD or reduce ID']
    );
  }
  if (thickness > 30) {
    return fail(
      `Calculated thickness is ${thickness.toFixed(1)} mm — unrealistically thick for a coiled strip.`,
      'Strip thicker than ~25 mm cannot be coiled.',
      ['Increase Weight', 'Reduce OD or increase ID', 'Increase Width']
    );
  }
  return { valid: true, message: '', hint: `Estimated thickness ≈ ${thickness.toFixed(2)} mm`, suggestions: [] };
}

/** Width: W = Weight×4e9/(π×(OD²−ID²)×Density) */
export function validateCoilWidth(weight: number, od: number, id: number, density: number): ValidationResult {
  if (!weight || !od || !id || !density) return OK;
  if (weight <= 0 || od <= 0 || id <= 0 || density <= 0)
    return fail('All values must be positive.', '', ['Check your inputs']);
  if (id >= od) {
    return fail(
      'Inner diameter must be less than outer diameter.',
      'ID cannot be equal to or greater than OD.',
      ['Reduce ID', 'Increase OD']
    );
  }

  const width = weight * 4e9 / (Math.PI * (od * od - id * id) * density);
  if (!isFinite(width) || width <= 0) {
    return fail(
      'The entered values produce an invalid width.',
      '',
      ['Verify Weight, OD, and ID values']
    );
  }
  if (width > 3000) {
    return fail(
      `Calculated width is ${width.toFixed(0)} mm — exceeds maximum mill width.`,
      'Typical coil width ranges from 20–2500 mm.',
      ['Reduce Weight', 'Increase OD']
    );
  }
  return { valid: true, message: '', hint: `Estimated width ≈ ${width.toFixed(0)} mm`, suggestions: [] };
}

/** Length: L = Weight/(Width/1000 × Thickness/1000 × Density) */
export function validateCoilLength(weight: number, thickness: number, width: number, density: number): ValidationResult {
  if (!weight || !thickness || !width || !density) return OK;
  if (weight <= 0 || thickness <= 0 || width <= 0 || density <= 0)
    return fail('All values must be positive.', '', ['Check your inputs']);

  const length = weight / (width / 1000 * thickness / 1000 * density);
  if (!isFinite(length) || length <= 0) {
    return fail(
      'The entered values produce an invalid coil length.',
      '',
      ['Verify Weight, Thickness, and Width']
    );
  }
  if (length > 50000) {
    return fail(
      `Calculated length is ${(length / 1000).toFixed(1)} km — unusually long. Verify inputs.`,
      'Typical coil lengths range from 50–15,000 m.',
      ['Reduce Weight', 'Increase Thickness or Width']
    );
  }
  if (length < 1) {
    return fail(
      `Calculated length is ${(length * 1000).toFixed(0)} mm — too short to form a coil.`,
      'A coil requires at least several meters of strip.',
      ['Increase Weight', 'Reduce Thickness or Width']
    );
  }
  return { valid: true, message: '', hint: `Estimated length ≈ ${length.toFixed(0)} m`, suggestions: [] };
}

/** Weight: W = π×(OD²−ID²)×Width×Density/4e9 */
export function validateCoilWeight(od: number, id: number, width: number, density: number): ValidationResult {
  if (!od || !id || !width || !density) return OK;
  if (od <= 0 || id <= 0 || width <= 0 || density <= 0)
    return fail('All values must be positive.', '', ['Check your inputs']);
  if (id >= od) {
    return fail(
      'Inner diameter must be less than outer diameter.',
      'ID cannot be equal to or greater than OD.',
      ['Reduce ID', 'Increase OD']
    );
  }

  const weight = Math.PI * (od * od - id * id) * width * density / 4e9;
  if (!isFinite(weight) || weight <= 0) {
    return fail(
      'The entered values produce an invalid weight.',
      '',
      ['Verify OD, ID, and Width values']
    );
  }
  if (weight > 50000) {
    return fail(
      `Calculated weight is ${(weight / 1000).toFixed(1)} tons — unusually heavy.`,
      'Typical coils weigh 1–30 tons.',
      ['Reduce OD', 'Increase ID', 'Reduce Width']
    );
  }
  return { valid: true, message: '', hint: `Estimated weight ≈ ${weight.toFixed(0)} kg`, suggestions: [] };
}

/**
 * Creates and attaches a validation UI to a calculator.
 * Returns control functions for updating validation state.
 */
export function createValidationUI(options: {
  container: HTMLElement;
  calcBtn: HTMLButtonElement;
}) {
  const { container, calcBtn } = options;

  // Create validation message element
  const el = document.createElement('div');
  el.id = 'validationMsg';
  el.className = 'coil-validation-msg hidden';
  container.appendChild(el);

  function update(result: ValidationResult) {
    if (!result.message && !result.hint) {
      el.classList.add('hidden');
      el.className = 'coil-validation-msg hidden';
      calcBtn.disabled = false;
      calcBtn.classList.remove('opacity-50', 'cursor-not-allowed');
      return;
    }

    el.classList.remove('hidden');

    if (result.valid) {
      // Green hint state
      el.className = 'coil-validation-msg coil-valid';
      el.innerHTML = `<span class="coil-validation-icon">✓</span> ${result.hint}`;
      calcBtn.disabled = false;
      calcBtn.classList.remove('opacity-50', 'cursor-not-allowed');
    } else {
      // Red error state
      el.className = 'coil-validation-msg coil-invalid';
      let html = `<span class="coil-validation-icon">⚠</span> <strong>${result.message}</strong>`;
      if (result.hint) html += `<br><span class="coil-validation-hint">${result.hint}</span>`;
      if (result.suggestions.length) {
        html += `<ul class="coil-validation-suggestions">`;
        result.suggestions.forEach(s => { html += `<li>• ${s}</li>`; });
        html += `</ul>`;
      }
      el.innerHTML = html;
      calcBtn.disabled = true;
      calcBtn.classList.add('opacity-50', 'cursor-not-allowed');
    }
  }

  function clear() {
    el.classList.add('hidden');
    el.className = 'coil-validation-msg hidden';
    calcBtn.disabled = false;
    calcBtn.classList.remove('opacity-50', 'cursor-not-allowed');
  }

  return { update, clear };
}
