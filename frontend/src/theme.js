/**
 * theme.js
 * ========
 * Material UI theme customization with Siemens brand colors.
 * Provides consistent styling across all components including
 * typography, colors, card styles, button variants, and data grid.
 *
 * Usage:
 *   import theme from './theme';
 *   <ThemeProvider theme={theme}>
 *     <App />
 *   </ThemeProvider>
 */

import { createTheme } from '@mui/material/styles';

// ---------------------------------------------------------------------------
// Siemens brand color palette
// ---------------------------------------------------------------------------

const SIEMENS_COLORS = {
  // Primary — Siemens Petrol (official brand color)
  petrol: '#009999',
  petrolDark: '#007A7A',
  petrolLight: '#33ADAD',
  petrolLighter: '#E6F5F5',

  // Secondary — Siemens Dark Blue
  darkBlue: '#003366',
  darkBlueDark: '#002244',
  darkBlueLight: '#335C85',

  // Accent
  coral: '#FF6B6B',
  amber: '#FFB347',
  green: '#4CAF50',
  greenLight: '#E8F5E9',

  // Neutrals
  white: '#FFFFFF',
  offWhite: '#F8F9FA',
  lightGray: '#F0F2F5',
  mediumGray: '#E0E3E8',
  gray: '#9E9E9E',
  darkGray: '#616161',
  charcoal: '#2D3436',
  black: '#1A1A2E',

  // Rating colors (1-5 scale)
  rating1: '#E53935', // Very Poor — Red
  rating2: '#FB8C00', // Poor — Orange
  rating3: '#FDD835', // Fair — Yellow
  rating4: '#7CB342', // Good — Light Green
  rating5: '#43A047', // Excellent — Green
};

// ---------------------------------------------------------------------------
// Theme creation
// ---------------------------------------------------------------------------

const theme = createTheme({
  // =========================================================================
  // COLOR PALETTE
  // =========================================================================
  palette: {
    mode: 'light',

    primary: {
      main: SIEMENS_COLORS.petrol,
      dark: SIEMENS_COLORS.petrolDark,
      light: SIEMENS_COLORS.petrolLight,
      contrastText: SIEMENS_COLORS.white,
    },

    secondary: {
      main: SIEMENS_COLORS.darkBlue,
      dark: SIEMENS_COLORS.darkBlueDark,
      light: SIEMENS_COLORS.darkBlueLight,
      contrastText: SIEMENS_COLORS.white,
    },

    error: {
      main: SIEMENS_COLORS.coral,
    },

    warning: {
      main: SIEMENS_COLORS.amber,
    },

    success: {
      main: SIEMENS_COLORS.green,
    },

    background: {
      default: SIEMENS_COLORS.lightGray,
      paper: SIEMENS_COLORS.white,
    },

    text: {
      primary: SIEMENS_COLORS.charcoal,
      secondary: SIEMENS_COLORS.darkGray,
    },

    divider: SIEMENS_COLORS.mediumGray,

    // Custom colors accessible via theme.palette.rating
    rating: {
      1: SIEMENS_COLORS.rating1,
      2: SIEMENS_COLORS.rating2,
      3: SIEMENS_COLORS.rating3,
      4: SIEMENS_COLORS.rating4,
      5: SIEMENS_COLORS.rating5,
    },

    // Custom colors accessible via theme.palette.siemens
    siemens: {
      petrol: SIEMENS_COLORS.petrol,
      petrolLight: SIEMENS_COLORS.petrolLighter,
      darkBlue: SIEMENS_COLORS.darkBlue,
    },
  },

  // =========================================================================
  // TYPOGRAPHY
  // =========================================================================
  typography: {
    fontFamily: [
      '"Segoe UI"',
      'Roboto',
      '"Helvetica Neue"',
      'Arial',
      'sans-serif',
    ].join(','),

    h4: {
      fontWeight: 700,
      fontSize: '1.75rem',
      color: SIEMENS_COLORS.charcoal,
    },

    h5: {
      fontWeight: 600,
      fontSize: '1.35rem',
      color: SIEMENS_COLORS.charcoal,
    },

    h6: {
      fontWeight: 600,
      fontSize: '1.1rem',
      color: SIEMENS_COLORS.charcoal,
    },

    subtitle1: {
      fontWeight: 500,
      fontSize: '0.95rem',
      color: SIEMENS_COLORS.darkGray,
    },

    subtitle2: {
      fontWeight: 500,
      fontSize: '0.85rem',
      color: SIEMENS_COLORS.gray,
    },

    body1: {
      fontSize: '0.9rem',
      lineHeight: 1.6,
    },

    body2: {
      fontSize: '0.825rem',
      lineHeight: 1.5,
    },

    button: {
      textTransform: 'none',
      fontWeight: 600,
    },
  },

  // =========================================================================
  // SHAPE
  // =========================================================================
  shape: {
    borderRadius: 10,
  },

  // =========================================================================
  // COMPONENT OVERRIDES
  // =========================================================================
  components: {
    // -----------------------------------------------------------------------
    // App Bar
    // -----------------------------------------------------------------------
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: SIEMENS_COLORS.darkBlue,
          boxShadow: '0 2px 8px rgba(0, 51, 102, 0.15)',
        },
      },
    },

    // -----------------------------------------------------------------------
    // Drawer (Sidebar)
    // -----------------------------------------------------------------------
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundColor: SIEMENS_COLORS.white,
          borderRight: `1px solid ${SIEMENS_COLORS.mediumGray}`,
        },
      },
    },

    // -----------------------------------------------------------------------
    // Cards
    // -----------------------------------------------------------------------
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          boxShadow: '0 2px 12px rgba(0, 0, 0, 0.06)',
          border: `1px solid ${SIEMENS_COLORS.mediumGray}`,
          transition: 'box-shadow 0.2s ease-in-out',
          '&:hover': {
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.1)',
          },
        },
      },
    },

    MuiCardHeader: {
      styleOverrides: {
        root: {
          paddingBottom: 8,
        },
        title: {
          fontSize: '1rem',
          fontWeight: 600,
        },
        subheader: {
          fontSize: '0.8rem',
        },
      },
    },

    // -----------------------------------------------------------------------
    // Paper
    // -----------------------------------------------------------------------
    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: 12,
        },
        elevation1: {
          boxShadow: '0 2px 12px rgba(0, 0, 0, 0.06)',
        },
      },
    },

    // -----------------------------------------------------------------------
    // Buttons
    // -----------------------------------------------------------------------
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          padding: '8px 20px',
          fontSize: '0.85rem',
          fontWeight: 600,
        },
        contained: {
          boxShadow: 'none',
          '&:hover': {
            boxShadow: '0 2px 8px rgba(0, 153, 153, 0.3)',
          },
        },
        outlined: {
          borderWidth: 2,
          '&:hover': {
            borderWidth: 2,
          },
        },
      },
    },

    MuiIconButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
        },
      },
    },

    // -----------------------------------------------------------------------
    // Chips
    // -----------------------------------------------------------------------
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          fontWeight: 500,
          fontSize: '0.8rem',
        },
      },
    },

    // -----------------------------------------------------------------------
    // Text Fields
    // -----------------------------------------------------------------------
    MuiTextField: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            borderRadius: 8,
          },
        },
      },
    },

    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 8,
        },
      },
    },

    // -----------------------------------------------------------------------
    // Select
    // -----------------------------------------------------------------------
    MuiSelect: {
      styleOverrides: {
        root: {
          borderRadius: 8,
        },
      },
    },

    // -----------------------------------------------------------------------
    // Tabs
    // -----------------------------------------------------------------------
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 600,
          fontSize: '0.85rem',
          minHeight: 48,
        },
      },
    },

    // -----------------------------------------------------------------------
    // Table
    // -----------------------------------------------------------------------
    MuiTableHead: {
      styleOverrides: {
        root: {
          backgroundColor: SIEMENS_COLORS.petrolLighter,
          '& .MuiTableCell-head': {
            fontWeight: 700,
            fontSize: '0.8rem',
            color: SIEMENS_COLORS.darkBlue,
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
          },
        },
      },
    },

    MuiTableRow: {
      styleOverrides: {
        root: {
          '&:nth-of-type(even)': {
            backgroundColor: SIEMENS_COLORS.offWhite,
          },
          '&:hover': {
            backgroundColor: SIEMENS_COLORS.petrolLighter,
          },
        },
      },
    },

    // -----------------------------------------------------------------------
    // Data Grid (MUI X)
    // -----------------------------------------------------------------------
    MuiDataGrid: {
      styleOverrides: {
        root: {
          border: 'none',
          borderRadius: 12,
          '& .MuiDataGrid-columnHeaders': {
            backgroundColor: SIEMENS_COLORS.petrolLighter,
            borderBottom: `2px solid ${SIEMENS_COLORS.petrol}`,
            fontSize: '0.8rem',
            fontWeight: 700,
            color: SIEMENS_COLORS.darkBlue,
          },
          '& .MuiDataGrid-cell': {
            fontSize: '0.825rem',
            borderBottom: `1px solid ${SIEMENS_COLORS.mediumGray}`,
          },
          '& .MuiDataGrid-row:hover': {
            backgroundColor: SIEMENS_COLORS.petrolLighter,
          },
          '& .MuiDataGrid-footerContainer': {
            borderTop: `2px solid ${SIEMENS_COLORS.mediumGray}`,
          },
        },
      },
    },

    // -----------------------------------------------------------------------
    // Tooltip
    // -----------------------------------------------------------------------
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: SIEMENS_COLORS.darkBlue,
          fontSize: '0.75rem',
          borderRadius: 6,
          padding: '6px 12px',
        },
      },
    },

    // -----------------------------------------------------------------------
    // Dialog
    // -----------------------------------------------------------------------
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 16,
        },
      },
    },

    MuiDialogTitle: {
      styleOverrides: {
        root: {
          fontSize: '1.15rem',
          fontWeight: 700,
        },
      },
    },

    // -----------------------------------------------------------------------
    // Alert
    // -----------------------------------------------------------------------
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          fontSize: '0.85rem',
        },
      },
    },

    // -----------------------------------------------------------------------
    // Linear Progress
    // -----------------------------------------------------------------------
    MuiLinearProgress: {
      styleOverrides: {
        root: {
          borderRadius: 4,
          height: 8,
        },
      },
    },

    // -----------------------------------------------------------------------
    // List Item
    // -----------------------------------------------------------------------
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          margin: '2px 8px',
          '&.Mui-selected': {
            backgroundColor: SIEMENS_COLORS.petrolLighter,
            color: SIEMENS_COLORS.petrol,
            '&:hover': {
              backgroundColor: SIEMENS_COLORS.petrolLighter,
            },
            '& .MuiListItemIcon-root': {
              color: SIEMENS_COLORS.petrol,
            },
          },
        },
      },
    },
  },
});

// ---------------------------------------------------------------------------
// Export rating colors for use in components
// ---------------------------------------------------------------------------

export const RATING_COLORS = {
  1: SIEMENS_COLORS.rating1,
  2: SIEMENS_COLORS.rating2,
  3: SIEMENS_COLORS.rating3,
  4: SIEMENS_COLORS.rating4,
  5: SIEMENS_COLORS.rating5,
};

export const RATING_LABELS = {
  1: 'Very Poor',
  2: 'Poor',
  3: 'Fair',
  4: 'Good',
  5: 'Excellent',
};

export const CHART_COLORS = [
  SIEMENS_COLORS.petrol,
  SIEMENS_COLORS.darkBlue,
  SIEMENS_COLORS.coral,
  SIEMENS_COLORS.amber,
  SIEMENS_COLORS.green,
];

export default theme;