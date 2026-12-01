/**
 * DqtLogo.jsx
 * ===========
 * Custom neutral DQT logo component.
 *
 * Logo concept:
 * - Shield: compliance / governance
 * - Check mark: validation / pass
 * - Data bars: analytics / dashboard reporting
 *
 * This avoids using or modifying official Siemens/TCS branding while still
 * giving the application a professional enterprise identity.
 */

import PropTypes from 'prop-types';
import { Box } from '@mui/material';

/**
 * Reusable DQT logo.
 *
 * @param {object} props
 * @param {number|string} props.size - Logo size in px or CSS unit.
 * @returns {JSX.Element}
 */
function DqtLogo({ size = 34 }) {
  return (
    <Box
      component="span"
      sx={{
        width: size,
        height: size,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
      aria-label="DQT logo"
      role="img"
    >
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Outer shield */}
        <path
          d="M32 4L54 13V29.5C54 43.8 45.1 56.2 32 60C18.9 56.2 10 43.8 10 29.5V13L32 4Z"
          fill="#00A6A6"
        />

        {/* Inner shield highlight */}
        <path
          d="M32 9L49 16V29.6C49 40.8 42.2 50.6 32 54C21.8 50.6 15 40.8 15 29.6V16L32 9Z"
          fill="#E6F7F7"
          opacity="0.95"
        />

        {/* Data bars */}
        <rect x="23" y="30" width="4.8" height="10" rx="1.5" fill="#003B70" />
        <rect x="30" y="25" width="4.8" height="15" rx="1.5" fill="#003B70" />
        <rect x="37" y="20" width="4.8" height="20" rx="1.5" fill="#003B70" />

        {/* Check mark */}
        <path
          d="M22 30.5L29.2 37.7L43 23.8"
          stroke="#22C55E"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Small top shine */}
        <path
          d="M22 17.5L32 13.5L42 17.5"
          stroke="#00A6A6"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.45"
        />
      </svg>
    </Box>
  );
}

DqtLogo.propTypes = {
  size: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
};

export default DqtLogo;