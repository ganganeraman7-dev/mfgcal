export interface TemplateStep {
  department_id: string;
  department_name: string;
  sequence: number;
  duration_days: number;
  is_parallel: boolean;
  parallel_group: number | null;
}

export interface TimelineStep {
  department_id: string;
  department_name: string;
  sequence: number;
  duration_days: number;
  is_parallel: boolean;
  parallel_group: number | null;
  target_date: string;
}

function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function calculateTimeline(steps: TemplateStep[], submissionDate: string): TimelineStep[] {
  const sorted = [...steps].sort((a, b) => b.sequence - a.sequence);
  const result: TimelineStep[] = [];
  let cursor = submissionDate;

  const processed = new Set<number>();

  for (const step of sorted) {
    if (processed.has(sorted.indexOf(step))) continue;

    if (step.is_parallel && step.parallel_group !== null) {
      const group = sorted.filter(s => s.parallel_group === step.parallel_group);
      const maxDuration = Math.max(...group.map(s => Math.max(s.duration_days, 1)));
      const targetDate = addDays(cursor, -maxDuration);

      for (const member of group) {
        processed.add(sorted.indexOf(member));
        result.push({ ...member, target_date: targetDate });
      }

      cursor = targetDate;
    } else {
      const duration = Math.max(step.duration_days, 1);
      const targetDate = addDays(cursor, -duration);
      processed.add(sorted.indexOf(step));
      result.push({ ...step, target_date: targetDate });
      cursor = targetDate;
    }
  }

  return result.sort((a, b) => a.sequence - b.sequence);
}

export function recalculateFromOverride(steps: TimelineStep[], changedIndex: number, newDate: string): TimelineStep[] {
  const updated = steps.map(s => ({ ...s }));
  updated[changedIndex].target_date = newDate;

  const changedSequence = updated[changedIndex].sequence;

  const downstream = updated
    .map((s, i) => ({ step: s, index: i }))
    .filter(({ step }) => step.sequence > changedSequence)
    .sort((a, b) => a.step.sequence - b.step.sequence);

  if (downstream.length === 0) return updated;

  let cursor = addDays(updated[changedIndex].target_date, Math.max(updated[changedIndex].duration_days, 1));

  const processed = new Set<number>();

  for (const { step, index } of downstream) {
    if (processed.has(index)) continue;

    if (step.is_parallel && step.parallel_group !== null) {
      const group = downstream.filter(d => d.step.parallel_group === step.parallel_group);
      for (const member of group) {
        processed.add(member.index);
        updated[member.index].target_date = cursor;
      }
      const maxDuration = Math.max(...group.map(d => Math.max(d.step.duration_days, 1)));
      cursor = addDays(cursor, maxDuration);
    } else {
      processed.add(index);
      updated[index].target_date = cursor;
      cursor = addDays(cursor, Math.max(step.duration_days, 1));
    }
  }

  return updated;
}
