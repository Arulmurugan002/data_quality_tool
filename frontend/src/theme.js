/**
 * theme.js
 * ========
 * Material UI theme customization for DQT – Data Quality Tool.
 *
 * Design goal:
 * - Clean enterprise dashboard look
 * - Softer colors for client-facing presentation
 * - Professional teal/blue palette without overly dark visual weight
 * - Consistent styling across cards, buttons, charts, tables, and navigation
 */

import { createTheme } from '@mui/material/styles';

// ---------------------------------------------------------------------------
// DQT enterprise color palette
// ---------------------------------------------------------------------------

const DQT_COLORS = {
  // Primary — softer enterprise teal
  petrol: '#008C8C',
  petrolDark: '#007575',
  petrolLight: '#33A3A3',
  petrolLighter: '#E6F7F7',

  // Secondary — softened enterprise blue for header/appbar
  darkBlue: '#006B6B',
  darkBlueDark: '#005A5A',
  darkBlueLight: '#1A8A8A',
  darkBlueLighter: '#E6F7F7',

  // Accent colors — softened for client dashboard UI
  coral: '#EF5350',
  coralLight: '#FDECEC',
  amber: '#F9A825',
  amberLight: '#FFF7E0',
  green: '#43A047',
  greenLight: '#E8F5E9',

  // Neutrals
  white: '#FFFFFF',
  offWhite: '#F8FAFC',
  lightGray: '#F1F5F9',
  mediumGray: '#E2E8F0',
  gray: '#94A3B8',
  darkGray: '#64748B',
  charcoal: '#1E293B',
  black: '#0F172A',

  // Rating colors (1-5 scale) — softer chart colors
  rating1: '#E53935', // Very Poor — red
  rating2: '#FB8C00', // Poor — orange
  rating3: '#FDD835', // Fair — yellow
  rating4: '#8BC34A', // Good — softer green
  rating5: '#66BB6A', // Excellent — medium green

  // Chart colors — softer and balanced
  chartTeal: '#00A6A6',
  chartBlue: '#1976A3',
  chartCoral: '#FF6B6B',
  chartAmber: '#FFB347',
  chartGreen: '#66BB6A',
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
      main: DQT_COLORS.petrol,
      dark: DQT_COLORS.petrolDark,
      light: DQT_COLORS.petrolLight,
      contrastText: DQT_COLORS.white,
    },

    secondary: {
      main: DQT_COLORS.darkBlue,
      dark: DQT_COLORS.darkBlueDark,
      light: DQT_COLORS.darkBlueLight,
      contrastText: DQT_COLORS.white,
    },

    error: {
      main: DQT_COLORS.coral,
      light: DQT_COLORS.coralLight,
    },

    warning: {
      main: DQT_COLORS.amber,
      light: DQT_COLORS.amberLight,
    },

    success: {
      main: DQT_COLORS.green,
      light: DQT_COLORS.greenLight,
    },

    background: {
      default: DQT_COLORS.lightGray,
      paper: DQT_COLORS.white,
    },

    text: {
      primary: DQT_COLORS.charcoal,
      secondary: DQT_COLORS.darkGray,
    },

    divider: DQT_COLORS.mediumGray,

    // Custom colors accessible via theme.palette.rating
    rating: {
      1: DQT_COLORS.rating1,
      2: DQT_COLORS.rating2,
      3: DQT_COLORS.rating3,
      4: DQT_COLORS.rating4,
      5: DQT_COLORS.rating5,
    },

    // Custom DQT colors accessible via theme.palette.dqt
    dqt: {
      teal: DQT_COLORS.petrol,
      tealLight: DQT_COLORS.petrolLighter,
      blue: DQT_COLORS.darkBlue,
      blueLight: DQT_COLORS.darkBlueLighter,
    },

    // Backward compatibility for existing code that references theme.palette.siemens
    siemens: {
      petrol: DQT_COLORS.petrol,
      petrolLight: DQT_COLORS.petrolLighter,
      darkBlue: DQT_COLORS.darkBlue,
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
      color: DQT_COLORS.charcoal,
    },

    h5: {
      fontWeight: 600,
      fontSize: '1.35rem',
      color: DQT_COLORS.charcoal,
    },

    h6: {
      fontWeight: 600,
      fontSize: '1.1rem',
      color: DQT_COLORS.charcoal,
    },

    subtitle1: {
      fontWeight: 500,
      fontSize: '0.95rem',
      color: DQT_COLORS.darkGray,
    },

    subtitle2: {
      fontWeight: 500,
      fontSize: '0.85rem',
      color: DQT_COLORS.darkGray,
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
          backgroundColor: DQT_COLORS.darkBlue,
          boxShadow: '0 2px 10px rgba(7, 89, 133, 0.18)',
        },
      },
    },

    // -----------------------------------------------------------------------
    // Drawer / Sidebar
    // -----------------------------------------------------------------------
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundColor: DQT_COLORS.white,
          borderRight: `1px solid ${DQT_COLORS.mediumGray}`,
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
          boxShadow: '0 2px 12px rgba(15, 23, 42, 0.06)',
          border: `1px solid ${DQT_COLORS.mediumGray}`,
          transition: 'box-shadow 0.2s ease-in-out, transform 0.2s ease-in-out',
          '&:hover': {
            boxShadow: '0 4px 18px rgba(15, 23, 42, 0.09)',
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
          boxShadow: '0 2px 12px rgba(15, 23, 42, 0.06)',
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
          fontWeight: 700,
        },
        contained: {
          boxShadow: 'none',
          '&:hover': {
            boxShadow: '0 2px 8px rgba(0, 140, 140, 0.24)',
          },
        },
        outlined: {
          borderWidth: 1.5,
          '&:hover': {
            borderWidth: 1.5,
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
          fontWeight: 600,
          fontSize: '0.78rem',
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
          backgroundColor: DQT_COLORS.petrolLighter,
          '& .MuiTableCell-head': {
            fontWeight: 700,
            fontSize: '0.8rem',
            color: DQT_COLORS.darkBlue,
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
            backgroundColor: DQT_COLORS.offWhite,
          },
          '&:hover': {
            backgroundColor: DQT_COLORS.petrolLighter,
          },
        },
      },
    },

    // -----------------------------------------------------------------------
    // Data Grid
    // -----------------------------------------------------------------------
    MuiDataGrid: {
      styleOverrides: {
        root: {
          border: 'none',
          borderRadius: 12,
          '& .MuiDataGrid-columnHeaders': {
            backgroundColor: DQT_COLORS.petrolLighter,
            borderBottom: `2px solid ${DQT_COLORS.petrol}`,
            fontSize: '0.8rem',
            fontWeight: 700,
            color: DQT_COLORS.darkBlue,
          },
          '& .MuiDataGrid-cell': {
            fontSize: '0.825rem',
            borderBottom: `1px solid ${DQT_COLORS.mediumGray}`,
          },
          '& .MuiDataGrid-row:hover': {
            backgroundColor: DQT_COLORS.petrolLighter,
          },
          '& .MuiDataGrid-footerContainer': {
            borderTop: `2px solid ${DQT_COLORS.mediumGray}`,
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
          backgroundColor: DQT_COLORS.darkBlue,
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
            backgroundColor: DQT_COLORS.petrolLighter,
            color: DQT_COLORS.petrol,
            '&:hover': {
              backgroundColor: DQT_COLORS.petrolLighter,
            },
            '& .MuiListItemIcon-root': {
              color: DQT_COLORS.petrol,
            },
          },
        },
      },
    },
  },
});

// ---------------------------------------------------------------------------
// Export chart colors for use in components
// ---------------------------------------------------------------------------

export const RATING_COLORS = {
  1: DQT_COLORS.rating1,
  2: DQT_COLORS.rating2,
  3: DQT_COLORS.rating3,
  4: DQT_COLORS.rating4,
  5: DQT_COLORS.rating5,
};

export const RATING_LABELS = {
  1: 'Very Poor',
  2: 'Poor',
  3: 'Fair',
  4: 'Good',
  5: 'Excellent',
};

export const CHART_COLORS = [
  DQT_COLORS.chartTeal,
  DQT_COLORS.chartBlue,
  DQT_COLORS.chartCoral,
  DQT_COLORS.chartAmber,
  DQT_COLORS.chartGreen,
];

export default theme;