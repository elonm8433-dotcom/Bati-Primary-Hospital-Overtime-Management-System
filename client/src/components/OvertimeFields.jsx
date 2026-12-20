import React from 'react';
import { OVERTIME_CATEGORIES } from '../../../shared/constants/overtime.js';
import { calculateOvertime } from '../../../shared/calculations/overtime.js';
import { Field, StatCard } from './UI.jsx';

export function OvertimeFields({ inputs, onChange, salary = 0, workMode = 'ONCALL', amharic = false }) {
  const calculation = calculateOvertime(Number(salary) || 0, inputs);
  return <>
    <div className="overtime-grid">
      {OVERTIME_CATEGORIES.filter((category) => workMode !== 'DUTY' || !category.onCall).map((category) => <Field key={category.key} label={amharic ? category.amharic : category.label}>
        <input type="number" min="0" max="31" step="0.5" value={inputs[category.key] ?? 0}
          onChange={(event) => onChange(category.key, event.target.value === '' ? '' : Math.max(0, Math.min(31, Number(event.target.value))))} />
      </Field>)}
    </div>
    <div className="stats-grid calculation-stats">
      <StatCard label={amharic ? 'ጠቅላላ ሰዓት' : 'Actual hours'} value={`${calculation.actualHours.toFixed(2)} h`} />
      <StatCard label={amharic ? 'የተመዘነ ሰዓት' : 'Weighted hours'} value={`${calculation.weightedHours.toFixed(2)} h`} />
      <StatCard label={amharic ? 'ተጠባባቂ የተመዘነ' : 'On-call weighted'} value={`${calculation.onCallWeightedHours.toFixed(2)} h`} />
      <StatCard label={amharic ? 'የአንድ ሰዓት ክፍያ' : 'Hourly rate'} value={`${calculation.hourlyRate.toFixed(2)} ETB`} />
      <StatCard label={amharic ? 'ጠቅላላ ክፍያ' : 'Total payment'} value={`${calculation.totalPayment.toFixed(2)} ETB`} />
    </div>
  </>;
}

export const emptyInputs = () => Object.fromEntries(OVERTIME_CATEGORIES.map((x) => [x.key, 0]));
