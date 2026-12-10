/* From Uiverse.io by gleydson_9898 - https://uiverse.io/gleydson_9898/new-treefrog-13 */
/* MIT License, Copyright (c) gleydson_9898 (Gleydson Dyego) */

import React, { useId } from 'react';
import './LiquidRadio.css';

interface LiquidRadioProps {
  value: 'metric' | 'imperial';
  onChange: (val: 'metric' | 'imperial') => void;
  className?: string;
}

export const LiquidRadio: React.FC<LiquidRadioProps> = ({
  value,
  onChange,
  className = '',
}) => {
  const baseId = useId();
  const metricId = `${baseId}-metric`;
  const imperialId = `${baseId}-imperial`;
  const name = `${baseId}-unit-radio`;

  return (
    <div className={`liquid-radio-group ${className}`}>
      <input
        type="radio"
        id={metricId}
        name={name}
        value="metric"
        checked={value === 'metric'}
        onChange={() => onChange('metric')}
      />
      <label htmlFor={metricId}>Metric (km/h)</label>

      <input
        type="radio"
        id={imperialId}
        name={name}
        value="imperial"
        checked={value === 'imperial'}
        onChange={() => onChange('imperial')}
      />
      <label htmlFor={imperialId}>Imperial (mph)</label>

      <div className="liquid-radio-slider" />
    </div>
  );
};
