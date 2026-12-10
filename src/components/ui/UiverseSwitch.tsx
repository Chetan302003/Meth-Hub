/* From Uiverse.io by mrhyddenn - https://uiverse.io/mrhyddenn/old-fish-66 */
/* MIT License, Copyright (c) mrhyddenn */

import React from 'react';
import './UiverseSwitch.css';

interface UiverseSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
}

export const UiverseSwitch: React.FC<UiverseSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  className = '',
  size = 'md',
}) => {
  const isSm = size === 'sm';

  return (
    <label
      className={`uiverse-switch select-none ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
      style={
        isSm
          ? {
              transform: 'scale(0.8)',
              transformOrigin: 'right center',
            }
          : undefined
      }
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="uiverse-slider" />
    </label>
  );
};
