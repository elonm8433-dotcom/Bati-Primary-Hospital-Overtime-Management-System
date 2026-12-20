import React from 'react';
import { ETHIOPIAN_MONTHS } from '../../../shared/constants/overtime.js';
import { Field } from './UI.jsx';

export function PeriodFields({ year, month, onYear, onMonth, compact = false }) {
  return <div className={`form-grid ${compact ? 'three-columns' : ''}`}>
    <Field label="Ethiopian year"><input type="number" min="1900" value={year} onChange={(e) => onYear(Number(e.target.value))} /></Field>
    <Field label="ወር / Month"><select value={month} onChange={(e) => onMonth(Number(e.target.value))}>
      {ETHIOPIAN_MONTHS.map((name, index) => <option key={name} value={index + 1}>{index + 1}. {name}</option>)}
    </select></Field>
  </div>;
}
