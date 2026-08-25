/**
 * Layout.jsx
 * ==========
 * Main application layout with AppBar, collapsible Sidebar,
 * and content area. Used as the parent route element —
 * child pages render inside the <Outlet />.
 *
 * Features:
 *   - Responsive sidebar (collapsible on small screens)
 *   - Active route highlighting
 *   - Siemens branding in AppBar
 *   - Smooth transitions
 */

import { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  AppBar,
  Box,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  Divider,
  Tooltip,
  useMediaQuery,
  useTheme,
} from '@mui/material';

// Icons
import MenuIcon from '@mui/icons-material/Menu';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import DashboardIcon from '@mui/icons-material/Dashboard';
import AssessmentIcon from '@mui/icons-material/Assessment';
import HistoryIcon from '@mui/icons-material/History';
import SettingsIcon from '@mui/icons-material/Settings';
import HealthAndSafetyIcon from '@mui/icons-material/HealthAndSafety';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Sidebar width when expanded */
const DRAWER_WIDTH = 240;

/** Sidebar width when collapsed */
const DRAWER_WIDTH_COLLAPSED = 68;

/** Navigation items */
const NAV_ITEMS = [
  {
    label: 'Dashboard',
    path: '/dashboard',
    icon: <DashboardIcon />,
    description: 'Overview & statistics',
  },
  {
    label: 'Run Assessment',
    path: '/assess',
    icon: <AssessmentIcon />,
    description: 'Upload & assess files',
  },,
  {
    label: 'History',
    path: '/history',
    icon: <HistoryIcon />,
    description: 'Past assessments',
  },
  {
    label: 'Configuration',
    path: '/config',
    icon: <SettingsIcon />,
    description: 'Teams & weights',
  },
];

/**
 * @brief Main layout component with AppBar, Sidebar, and content area.
 * @returns {JSX.Element} Layout wrapping child routes via Outlet.
 */
function Layout() {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  // Sidebar state
  const [sidebarOpen, setSidebarOpen] = useState(!isMobile);
  const [mobileOpen, setMobileOpen] = useState(false);

  /**
   * @brief Check if a nav item is currently active.
   * @param {string} path - The nav item's path.
   * @returns {boolean} True if the current route starts with the path.
   */
  const isActive = (path) => {
    if (path === '/dashboard') {
      return location.pathname === '/dashboard' || location.pathname === '/';
    }
    return location.pathname.startsWith(path);
  };

  /**
   * @brief Handle navigation item click.
   * @param {string} path - The path to navigate to.
   */
  const handleNavClick = (path) => {
    navigate(path);
    if (isMobile) setMobileOpen(false);
  };

  /**
   * @brief Toggle sidebar expanded/collapsed state.
   */
  const toggleSidebar = () => {
    if (isMobile) {
      setMobileOpen(!mobileOpen);
    } else {
      setSidebarOpen(!sidebarOpen);
    }
  };

  // Current drawer width based on state
  const currentDrawerWidth = sidebarOpen ? DRAWER_WIDTH : DRAWER_WIDTH_COLLAPSED;

  // -------------------------------------------------------------------------
  // Sidebar content (shared between permanent and temporary drawers)
  // -------------------------------------------------------------------------
  const sidebarContent = (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
      }}
    >
      {/* Sidebar header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: sidebarOpen ? 'space-between' : 'center',
          px: sidebarOpen ? 2 : 1,
          py: 1.5,
          minHeight: 64,
        }}
      >
        {sidebarOpen && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <HealthAndSafetyIcon
              sx={{ color: 'primary.main', fontSize: 28 }}
            />
            <Box>
              <Typography
                variant="subtitle2"
                sx={{
                  fontWeight: 700,
                  color: 'primary.main',
                  fontSize: '0.75rem',
                  lineHeight: 1.2,
                }}
              >
                SIEMENS
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  color: 'text.secondary',
                  fontSize: '0.65rem',
                  lineHeight: 1.2,
                }}
              >
                Data Quality Tool
              </Typography>
            </Box>
          </Box>
        )}

        {!isMobile && (
          <IconButton onClick={toggleSidebar} size="small">
            {sidebarOpen ? <ChevronLeftIcon /> : <MenuIcon />}
          </IconButton>
        )}
      </Box>

      <Divider />

      {/* Navigation items */}
      <List sx={{ flex: 1, pt: 1 }}>
        {NAV_ITEMS.map((item) => (
          <Tooltip
            key={item.path}
            title={sidebarOpen ? '' : item.label}
            placement="right"
            arrow
          >
            <ListItemButton
              selected={isActive(item.path)}
              onClick={() => handleNavClick(item.path)}
              sx={{
                minHeight: 48,
                justifyContent: sidebarOpen ? 'initial' : 'center',
                px: sidebarOpen ? 2.5 : 2,
                mb: 0.5,
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: 0,
                  mr: sidebarOpen ? 2 : 0,
                  justifyContent: 'center',
                  color: isActive(item.path)
                    ? 'primary.main'
                    : 'text.secondary',
                }}
              >
                {item.icon}
              </ListItemIcon>

              {sidebarOpen && (
                <ListItemText
                  primary={item.label}
                  secondary={item.description}
                  primaryTypographyProps={{
                    fontSize: '0.85rem',
                    fontWeight: isActive(item.path) ? 700 : 500,
                  }}
                  secondaryTypographyProps={{
                    fontSize: '0.7rem',
                  }}
                />
              )}
            </ListItemButton>
          </Tooltip>
        ))}
      </List>

      <Divider />

      {/* Footer */}
      {sidebarOpen && (
        <Box sx={{ p: 2 }}>
          <Typography
            variant="caption"
            sx={{ color: 'text.secondary', fontSize: '0.65rem' }}
          >
            DQT v2.0.0
          </Typography>
        </Box>
      )}
    </Box>
  );

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {/* ================================================================= */}
      {/* APP BAR                                                           */}
      {/* ================================================================= */}
      <AppBar
        position="fixed"
        sx={{
          zIndex: (theme) => theme.zIndex.drawer + 1,
          ml: isMobile ? 0 : `${currentDrawerWidth}px`,
          width: isMobile ? '100%' : `calc(100% - ${currentDrawerWidth}px)`,
          transition: 'width 0.2s ease, margin-left 0.2s ease',
        }}
      >
        <Toolbar>
          {/* Mobile menu button */}
          {isMobile && (
            <IconButton
              color="inherit"
              edge="start"
              onClick={toggleSidebar}
              sx={{ mr: 2 }}
            >
              <MenuIcon />
            </IconButton>
          )}

          {/* Title */}
          <Typography
            variant="h6"
            noWrap
            sx={{
              flexGrow: 1,
              color: 'white',
              fontWeight: 700,
              fontSize: '1rem',
            }}
          >
            Data Quality Assessment Tool
          </Typography>

          {/* Right side — version badge */}
          <Box
            sx={{
              backgroundColor: 'rgba(255, 255, 255, 0.15)',
              borderRadius: 2,
              px: 1.5,
              py: 0.5,
            }}
          >
            <Typography
              variant="caption"
              sx={{ color: 'white', fontWeight: 600, fontSize: '0.7rem' }}
            >
              v2.0.0
            </Typography>
          </Box>
        </Toolbar>
      </AppBar>

      {/* ================================================================= */}
      {/* SIDEBAR — Mobile (temporary drawer)                               */}
      {/* ================================================================= */}
      {isMobile && (
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            '& .MuiDrawer-paper': {
              width: DRAWER_WIDTH,
              boxSizing: 'border-box',
            },
          }}
        >
          {sidebarContent}
        </Drawer>
      )}

      {/* ================================================================= */}
      {/* SIDEBAR — Desktop (permanent drawer)                              */}
      {/* ================================================================= */}
      {!isMobile && (
        <Drawer
          variant="permanent"
          sx={{
            width: currentDrawerWidth,
            flexShrink: 0,
            transition: 'width 0.2s ease',
            '& .MuiDrawer-paper': {
              width: currentDrawerWidth,
              boxSizing: 'border-box',
              transition: 'width 0.2s ease',
              overflowX: 'hidden',
            },
          }}
        >
          {/* Spacer for AppBar height */}
          <Toolbar />
          {sidebarContent}
        </Drawer>
      )}

      {/* ================================================================= */}
      {/* MAIN CONTENT AREA                                                 */}
      {/* ================================================================= */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 3,
          mt: 8, // AppBar height offset
          minHeight: 'calc(100vh - 64px)',
          backgroundColor: 'background.default',
          transition: 'margin-left 0.2s ease',
          overflow: 'auto',
        }}
      >
        {/* Child page renders here */}
        <Outlet />
      </Box>
    </Box>
  );
}

export default Layout;