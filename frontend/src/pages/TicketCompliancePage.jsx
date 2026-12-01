/**
 * TicketCompliancePage.jsx
 * ========================
 * Ticket Compliance dashboard page.
 * Displays compliance assessment results with:
 *   - Summary cards
 *   - Per-check pass/fail breakdown
 *   - Full scored results table with filters
 *   - Aged Tickets section with date range filter
 *   - Work Notes Issues section
 *   - Excel report download
 */

import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  Box,
  Card,
  CardContent,
  Grid,
  Typography,
  Button,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Chip,
  Alert,
  CircularProgress,
  Tabs,
  Tab,
  Tooltip,
  IconButton,
  InputAdornment,
  Divider,
} from '@mui/material';

import DownloadIcon from '@mui/icons-material/Download';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import CancelIcon from '@mui/icons-material/Cancel';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import EditNoteIcon from '@mui/icons-material/EditNote';
import ReplayIcon from '@mui/icons-material/Replay';
import CalendarTodayIcon from '@mui/icons-material/CalendarToday';
import FilterListIcon from '@mui/icons-material/FilterList';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';

import api from '../api/client';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STATUS_CONFIG = {
  compliant: {
    label: 'Compliant',
    color: '#4CAF50',
    bgColor: '#C6EFCE',
    icon: <CheckCircleIcon sx={{ fontSize: 14 }} />,
  },
  partial: {
    label: 'Partial',
    color: '#E67E22',
    bgColor: '#FFEB9C',
    icon: <WarningAmberIcon sx={{ fontSize: 14 }} />,
  },
  non_compliant: {
    label: 'Non-Compliant',
    color: '#F44336',
    bgColor: '#FFC7CE',
    icon: <CancelIcon sx={{ fontSize: 14 }} />,
  },
};

const SCORE_COLORS = {
  1: '#4CAF50',
  0: '#F44336',
};

function TicketCompliancePage() {
  // -------------------------------------------------------------------------
  // State — dashboard
  // -------------------------------------------------------------------------
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState(null);
  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState('');

  // -------------------------------------------------------------------------
  // State — tabs
  // -------------------------------------------------------------------------
  const [activeTab, setActiveTab] = useState(0);

  // -------------------------------------------------------------------------
  // State — all results
  // -------------------------------------------------------------------------
  const [results, setResults] = useState([]);
  const [resultsTotal, setResultsTotal] = useState(0);
  const [resultsPage, setResultsPage] = useState(0);
  const [resultsPageSize, setResultsPageSize] = useState(25);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [stateFilter, setStateFilter] = useState('');
  const [complianceFilter, setComplianceFilter] = useState('');
  const [searchText, setSearchText] = useState('');

  // -------------------------------------------------------------------------
  // State — aged tickets
  // -------------------------------------------------------------------------
  const [agedTickets, setAgedTickets] = useState([]);
  const [agedLoading, setAgedLoading] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // -------------------------------------------------------------------------
  // State — work notes
  // -------------------------------------------------------------------------
  const [workNotesIssues, setWorkNotesIssues] = useState([]);
  const [workNotesLoading, setWorkNotesLoading] = useState(false);

  // -------------------------------------------------------------------------
  // State — separate report downloads
  // -------------------------------------------------------------------------
  const [downloadingAgedReport, setDownloadingAgedReport] = useState(false);
  const [downloadingWorkNotesReport, setDownloadingWorkNotesReport] = useState(false);

  // -------------------------------------------------------------------------
  // Fetch teams
  // -------------------------------------------------------------------------
  useEffect(() => {
    const fetchTeams = async () => {
      try {
        const data = await api.getTeams();
        setTeams((data || []).filter((team) => team.enabled));
      } catch {
        // Team dropdown is optional on this page.
      }
    };

    fetchTeams();
  }, []);

  // -------------------------------------------------------------------------
  // Fetch dashboard
  // -------------------------------------------------------------------------
  const fetchDashboard = useCallback(async () => {
    setLoading(true);

    try {
      const data = await api.compliance.getDashboard(selectedTeam || null);
      setDashboard(data);
    } catch (err) {
      toast.error(`Failed to load compliance dashboard: ${err.message}`);
      setDashboard(null);
    } finally {
      setLoading(false);
    }
  }, [selectedTeam]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  // -------------------------------------------------------------------------
  // Fetch all results
  // -------------------------------------------------------------------------
  const fetchResults = useCallback(async () => {
    if (!dashboard?.assessment?.id) return;

    setResultsLoading(true);

    try {
      const data = await api.compliance.getResults(dashboard.assessment.id, {
        page: resultsPage + 1,
        pageSize: resultsPageSize,
        state: stateFilter || undefined,
        complianceStatus: complianceFilter || undefined,
        search: searchText || undefined,
      });

      setResults(data.results || []);
      setResultsTotal(data.total_count || 0);
    } catch (err) {
      toast.error(`Failed to load results: ${err.message}`);
    } finally {
      setResultsLoading(false);
    }
  }, [
    dashboard?.assessment?.id,
    resultsPage,
    resultsPageSize,
    stateFilter,
    complianceFilter,
    searchText,
  ]);

  useEffect(() => {
    if (activeTab === 0) {
      fetchResults();
    }
  }, [activeTab, fetchResults]);

  // -------------------------------------------------------------------------
  // Fetch aged tickets
  // -------------------------------------------------------------------------
  const fetchAgedTickets = useCallback(async () => {
    if (!dashboard?.assessment?.id) return;

    setAgedLoading(true);

    try {
      const data = await api.compliance.getAgedTickets(
        dashboard.assessment.id,
        dateFrom || null,
        dateTo || null
      );

      setAgedTickets(data || []);
    } catch (err) {
      toast.error(`Failed to load aged tickets: ${err.message}`);
    } finally {
      setAgedLoading(false);
    }
  }, [dashboard?.assessment?.id, dateFrom, dateTo]);

  useEffect(() => {
    if (activeTab === 1) {
      fetchAgedTickets();
    }
  }, [activeTab, fetchAgedTickets]);

  // -------------------------------------------------------------------------
  // Fetch work notes issues
  // -------------------------------------------------------------------------
  const fetchWorkNotesIssues = useCallback(async () => {
    if (!dashboard?.assessment?.id) return;

    setWorkNotesLoading(true);

    try {
      const data = await api.compliance.getWorkNotesIssues(
        dashboard.assessment.id
      );

      setWorkNotesIssues(data || []);
    } catch (err) {
      toast.error(`Failed to load work notes issues: ${err.message}`);
    } finally {
      setWorkNotesLoading(false);
    }
  }, [dashboard?.assessment?.id]);

  useEffect(() => {
    if (activeTab === 2) {
      fetchWorkNotesIssues();
    }
  }, [activeTab, fetchWorkNotesIssues]);

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------
  const handleTeamChange = (event) => {
    setSelectedTeam(event.target.value);
    setResultsPage(0);
    setActiveTab(0);
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setResultsPage(0);
    fetchResults();
  };

  const handleDownloadReport = async () => {
    if (!dashboard?.assessment?.id) return;

    try {
      await api.compliance.downloadReport(dashboard.assessment.id);
      toast.success('Compliance report downloaded!');
    } catch (err) {
      toast.error(`Download failed: ${err.message}`);
    }
  };

  const handleDownloadAgedTicketsReport = async () => {
    if (!dashboard?.assessment?.id) {
      toast.error('No compliance assessment is available.');
      return;
    }

    setDownloadingAgedReport(true);

    try {
      await api.compliance.downloadAgedTicketsReport(
        dashboard.assessment.id,
        dateFrom || null,
        dateTo || null
      );

      toast.success('Aged tickets report downloaded!');
    } catch (err) {
      toast.error(`Aged tickets download failed: ${err.message}`);
    } finally {
      setDownloadingAgedReport(false);
    }
  };

  const handleDownloadWorkNotesIssuesReport = async () => {
    if (!dashboard?.assessment?.id) {
      toast.error('No compliance assessment is available.');
      return;
    }

    setDownloadingWorkNotesReport(true);

    try {
      await api.compliance.downloadWorkNotesIssuesReport(
        dashboard.assessment.id
      );

      toast.success('Work notes issues report downloaded!');
    } catch (err) {
      toast.error(`Work notes issues download failed: ${err.message}`);
    } finally {
      setDownloadingWorkNotesReport(false);
    }
  };

  const handleClearDateFilter = () => {
    setDateFrom('');
    setDateTo('');
  };

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  const renderStatusChip = (status) => {
    const config = STATUS_CONFIG[status] || STATUS_CONFIG.non_compliant;

    return (
      <Chip
        label={config.label}
        size="small"
        icon={config.icon}
        sx={{
          backgroundColor: config.bgColor,
          color: config.color,
          fontWeight: 600,
          fontSize: '0.7rem',
          '& .MuiChip-icon': { color: config.color },
        }}
      />
    );
  };

  const renderScoreBadge = (score) => {
    const color = SCORE_COLORS[score] || '#999';

    return (
      <Box
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 28,
          height: 28,
          borderRadius: '50%',
          backgroundColor: `${color}20`,
          color,
          fontWeight: 700,
          fontSize: '0.8rem',
        }}
      >
        {score}
      </Box>
    );
  };

  /**
   * @brief Render pass percentage chip for compliance check cards.
   * @param {number} passCount - Number of tickets that passed the check.
   * @param {number} totalCount - Total active tickets.
   * @param {string} label - Text after percentage, e.g. "Updated".
   * @returns {JSX.Element} Percentage chip.
   */
  const renderPassPercentageChip = (passCount, totalCount, label) => {
    const safePassCount = Number(passCount || 0);
    const safeTotalCount = Number(totalCount || 0);

    const percentage =
      safeTotalCount > 0
        ? Math.round((safePassCount / safeTotalCount) * 100)
        : 0;

    return (
      <Chip
        label={`${percentage}% ${label}`}
        size="small"
        sx={{
          fontSize: '0.65rem',
          height: 20,
          backgroundColor: '#C6EFCE',
          color: '#4CAF50',
          fontWeight: 600,
        }}
      />
    );
  };

  /**
   * Format date safely.
   *
   * Important:
   * If backend returns date-only string like YYYY-MM-DD, do not pass it through
   * new Date("YYYY-MM-DD") because browsers may interpret it as UTC and shift
   * the displayed day depending on timezone.
   */
  const formatDate = (value) => {
    if (!value) return '—';

    const valueStr = String(value).trim();

    const dateOnlyMatch = valueStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnlyMatch) {
      const [, year, month, day] = dateOnlyMatch;
      const localDate = new Date(Number(year), Number(month) - 1, Number(day));

      return localDate.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }

    try {
      const date = new Date(valueStr);
      if (Number.isNaN(date.getTime())) return '—';

      return date.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return '—';
    }
  };

  /**
   * Return raw date-only value for concise tooltips/table cells where required.
   */
  const formatDateOnlyRaw = (value) => {
    if (!value) return '—';

    const valueStr = String(value).trim();

    if (/^\d{4}-\d{2}-\d{2}$/.test(valueStr)) {
      return valueStr;
    }

    return valueStr.slice(0, 10);
  };

  /**
   * Format whole working days.
   */
  const formatDays = (days) => {
    if (days === null || days === undefined) return '—';
    return `${Math.round(Number(days))}d`;
  };

  const assessment = dashboard?.assessment;

  // -------------------------------------------------------------------------
  // Loading
  // -------------------------------------------------------------------------
  if (loading) {
    return (
      <Box
        sx={{
          minHeight: 400,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <CircularProgress size={48} />
      </Box>
    );
  }

  // -------------------------------------------------------------------------
  // No data
  // -------------------------------------------------------------------------
  if (!assessment) {
    return (
      <Box>
        <Box sx={{ mb: 3 }}>
          <Typography variant="h4" gutterBottom sx={{ mb: 0.5 }}>
            Ticket Compliance
          </Typography>
          <Typography variant="subtitle1" color="text.secondary">
            Compliance assessment for active tickets
          </Typography>
        </Box>

        <Alert severity="info" sx={{ mt: 2 }}>
          <Typography variant="body1" sx={{ fontWeight: 600 }}>
            No compliance assessment data available
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            Go to <strong>Run Assessment</strong> and select{' '}
            <strong>Compliance Check</strong> or <strong>Both</strong> to run a
            compliance assessment on your ticket data.
          </Typography>
        </Alert>
      </Box>
    );
  }

  // -------------------------------------------------------------------------
  // Main render
  // -------------------------------------------------------------------------
  return (
    <Box>
      {/* Header */}
      <Box
        sx={{
          mb: 3,
          gap: 2,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
        }}
      >
        <Box>
          <Typography variant="h4" gutterBottom sx={{ mb: 0.5 }}>
            Ticket Compliance
          </Typography>
          <Typography variant="subtitle1" color="text.secondary">
            Compliance assessment for active tickets •{' '}
            <Typography component="span" variant="subtitle1" sx={{ fontWeight: 600 }}>
              {assessment.team_name}
            </Typography>
            {' '}• {formatDate(assessment.created_at)}
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Team</InputLabel>
            <Select value={selectedTeam} label="Team" onChange={handleTeamChange}>
              <MenuItem value="">All Teams</MenuItem>
              {teams.map((team) => (
                <MenuItem key={team.team_id} value={team.team_id}>
                  {team.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Tooltip title="Refresh data">
            <IconButton onClick={fetchDashboard} color="primary">
              <RefreshIcon />
            </IconButton>
          </Tooltip>

          <Button
            variant="contained"
            startIcon={<DownloadIcon />}
            onClick={handleDownloadReport}
            sx={{ whiteSpace: 'nowrap' }}
          >
            Download Report
          </Button>
        </Box>
      </Box>

      {/* Overview Cards */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
            <CardContent sx={{ py: 0, '&:last-child': { pb: 0 } }}>
              <Typography variant="overline" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                TOTAL TICKETS IN FILE
              </Typography>
              <Typography variant="h4" sx={{ fontWeight: 800, color: '#1B3A5C' }}>
                {assessment.total_input_count}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                All tickets from ENOW export
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 6, sm: 3 }}>
          <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
            <CardContent sx={{ py: 0, '&:last-child': { pb: 0 } }}>
              <Typography variant="overline" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                ACTIVE / OPENED TICKETS
              </Typography>
              <Typography variant="h4" sx={{ fontWeight: 800, color: '#009999' }}>
                {assessment.active_ticket_count}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {assessment.total_input_count > 0
                  ? `${((assessment.active_ticket_count / assessment.total_input_count) * 100).toFixed(0)}%`
                  : '0%'} of total tickets
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 6, sm: 3 }}>
          <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
            <CardContent sx={{ py: 0, '&:last-child': { pb: 0 } }}>
              <Typography variant="overline" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                EXCLUDED
              </Typography>
              <Typography variant="h4" sx={{ fontWeight: 800, color: '#999' }}>
                {assessment.excluded_ticket_count}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Closed / Resolved / Other states
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 6, sm: 3 }}>
          <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
            <CardContent sx={{ py: 0, '&:last-child': { pb: 0 } }}>
              <Typography variant="overline" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                ENOW EXPORT DATE
              </Typography>
              <Typography variant="h6" sx={{ fontWeight: 700, color: '#1B3A5C', mt: 0.5 }}>
                {assessment.file_last_modified
                  ? formatDate(assessment.file_last_modified)
                  : formatDate(assessment.created_at)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {assessment.input_filename}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Summary Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card sx={{ textAlign: 'center', py: 2.5 }}>
            <CardContent sx={{ py: 0, '&:last-child': { pb: 0 } }}>
              <Typography variant="overline" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                COMPLIANCE SCORE
              </Typography>
              <Typography
                variant="h4"
                sx={{
                  fontWeight: 800,
                  color:
                    assessment.mean_compliance_score !== null
                      ? assessment.mean_compliance_score >= 2.5
                        ? '#4CAF50'
                        : assessment.mean_compliance_score >= 1.5
                          ? '#FF9800'
                          : '#F44336'
                      : '#999',
                }}
              >
                {assessment.mean_compliance_score !== null
                  ? assessment.mean_compliance_score.toFixed(1)
                  : 'N/A'}
                <Typography component="span" variant="body2" sx={{ fontWeight: 400, color: 'text.secondary' }}>
                  {' '}/3
                </Typography>
              </Typography>
              <FactCheckIcon sx={{ color: 'text.disabled', fontSize: 20, mt: 0.5 }} />
            </CardContent>
          </Card>
        </Grid>

        {[
          ['COMPLIANT', assessment.compliant_count, '#4CAF50', '4px solid #4CAF50'],
          ['PARTIAL', assessment.partial_compliant_count, '#FF9800', '4px solid #FF9800'],
          ['NON-COMPLIANT', assessment.non_compliant_count, '#F44336', '4px solid #F44336'],
        ].map(([label, count, color, border]) => (
          <Grid size={{ xs: 6, sm: 3 }} key={label}>
            <Card sx={{ textAlign: 'center', py: 2.5, borderLeft: border }}>
              <CardContent sx={{ py: 0, '&:last-child': { pb: 0 } }}>
                <Typography variant="overline" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                  {label}
                </Typography>
                <Typography variant="h4" sx={{ fontWeight: 800, color }}>
                  {count}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {assessment.active_ticket_count > 0
                    ? `${((count / assessment.active_ticket_count) * 100).toFixed(0)}%`
                    : '0%'} of active tickets
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Per-check Breakdown */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Card variant="outlined">
            <CardContent sx={{ py: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                <ReplayIcon sx={{ color: '#009999', fontSize: 20 }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  Reopen Check
                </Typography>

                {renderPassPercentageChip(
                  assessment.reopen_pass_count,
                  assessment.active_ticket_count,
                  'Not Reopened'
                )}
              </Box>

              <PassFailCounts
                passLabel="Not Reopened"
                failLabel="Reopened"
                pass={assessment.reopen_pass_count}
                fail={assessment.reopen_fail_count}
              />
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Card variant="outlined">
            <CardContent sx={{ py: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                <EditNoteIcon sx={{ color: '#E67E22', fontSize: 20 }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  Work Notes Update
                </Typography>

                <Chip
                  label={`≤${assessment.threshold_work_notes_days} working days`}
                  size="small"
                  variant="outlined"
                  sx={{ fontSize: '0.65rem', height: 20 }}
                />

                {renderPassPercentageChip(
                  assessment.work_notes_pass_count,
                  assessment.active_ticket_count,
                  'Updated'
                )}
              </Box>

              <PassFailCounts
                passLabel="Updated"
                failLabel="Stale / Missing"
                pass={assessment.work_notes_pass_count}
                fail={assessment.work_notes_fail_count}
              />
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 4 }}>
          <Card variant="outlined">
            <CardContent sx={{ py: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                <AccessTimeIcon sx={{ color: '#9C27B0', fontSize: 20 }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  Aged Ticket Check
                </Typography>

                <Chip
                  label={`≤${assessment.threshold_aged_days} working days`}
                  size="small"
                  variant="outlined"
                  sx={{ fontSize: '0.65rem', height: 20 }}
                />

                {renderPassPercentageChip(
                  assessment.aged_pass_count,
                  assessment.active_ticket_count,
                  'Within Limit'
                )}
              </Box>

              <PassFailCounts
                passLabel="Within Limit"
                failLabel="Aged"
                pass={assessment.aged_pass_count}
                fail={assessment.aged_fail_count}
              />
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tabs */}
      <Card>
        <Tabs
          value={activeTab}
          onChange={(_, newValue) => setActiveTab(newValue)}
          sx={{
            borderBottom: 1,
            borderColor: 'divider',
            px: 2,
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 600 },
          }}
        >
          <Tab
            label={
              <TabLabel
                icon={<FactCheckIcon sx={{ fontSize: 18 }} />}
                label="All Results"
                count={assessment.active_ticket_count}
              />
            }
          />
          <Tab
            label={
              <TabLabel
                icon={<AccessTimeIcon sx={{ fontSize: 18 }} />}
                label="Aged Tickets"
                count={dashboard.total_aged_count}
                danger={dashboard.total_aged_count > 0}
              />
            }
          />
          <Tab
            label={
              <TabLabel
                icon={<EditNoteIcon sx={{ fontSize: 18 }} />}
                label="Work Notes Issues"
                count={dashboard.total_work_notes_issues_count}
                danger={dashboard.total_work_notes_issues_count > 0}
              />
            }
          />
        </Tabs>

        {/* All Results */}
        {activeTab === 0 && (
          <Box>
            <Box sx={{ p: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
              <form onSubmit={handleSearchSubmit} style={{ flex: 1, minWidth: 200 }}>
                <TextField
                  size="small"
                  placeholder="Search ticket # or assignee..."
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  fullWidth
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                      </InputAdornment>
                    ),
                  }}
                />
              </form>

              <FormControl size="small" sx={{ minWidth: 140 }}>
                <InputLabel>State</InputLabel>
                <Select
                  value={stateFilter}
                  label="State"
                  onChange={(event) => {
                    setStateFilter(event.target.value);
                    setResultsPage(0);
                  }}
                >
                  <MenuItem value="">All States</MenuItem>
                  <MenuItem value="In Progress">In Progress</MenuItem>
                  <MenuItem value="On Hold">On Hold</MenuItem>
                  <MenuItem value="New">New</MenuItem>
                  <MenuItem value="Open">Open</MenuItem>
                </Select>
              </FormControl>

              <FormControl size="small" sx={{ minWidth: 160 }}>
                <InputLabel>Compliance</InputLabel>
                <Select
                  value={complianceFilter}
                  label="Compliance"
                  onChange={(event) => {
                    setComplianceFilter(event.target.value);
                    setResultsPage(0);
                  }}
                >
                  <MenuItem value="">All</MenuItem>
                  <MenuItem value="compliant">Compliant (3/3)</MenuItem>
                  <MenuItem value="partial">Partial (1-2/3)</MenuItem>
                  <MenuItem value="non_compliant">Non-Compliant (0/3)</MenuItem>
                </Select>
              </FormControl>
            </Box>

            <TableContainer>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <HeaderCell>Incident #</HeaderCell>
                    <HeaderCell>State</HeaderCell>
                    <HeaderCell>Assigned To</HeaderCell>
                    <HeaderCell>Opened</HeaderCell>
                    <HeaderCell align="center">
                      <Tooltip title="1 = Not Reopened, 0 = Reopened">
                        <HeaderTooltip label="Reopen" />
                      </Tooltip>
                    </HeaderCell>
                    <HeaderCell align="center">
                      <Tooltip title={`1 = Updated within ${assessment.threshold_work_notes_days} working days, excluding weekends`}>
                        <HeaderTooltip label="Work Notes" />
                      </Tooltip>
                    </HeaderCell>
                    <HeaderCell align="center">
                      <Tooltip title={`1 = Open ≤ ${assessment.threshold_aged_days} working days, excluding weekends`}>
                        <HeaderTooltip label="Aged" />
                      </Tooltip>
                    </HeaderCell>
                    <HeaderCell align="center">Total</HeaderCell>
                    <HeaderCell align="center">Status</HeaderCell>
                  </TableRow>
                </TableHead>

                <TableBody>
                  {resultsLoading ? (
                    <LoadingRow colSpan={9} />
                  ) : results.length === 0 ? (
                    <EmptyRow colSpan={9} message="No results found" />
                  ) : (
                    results.map((row) => (
                      <TableRow key={row.id} hover>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.8rem' }}>
                          {row.incident_number}
                        </TableCell>
                        <TableCell>
                          <Chip label={row.state} size="small" variant="outlined" sx={{ fontSize: '0.7rem', height: 22 }} />
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.8rem', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {row.assigned_to || '—'}
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.75rem' }}>
                          {formatDate(row.opened_date)}
                        </TableCell>
                        <TableCell align="center">
                          {renderScoreBadge(row.reopen_score)}
                        </TableCell>
                        <TableCell align="center">
                          <Tooltip
                            title={
                              row.last_work_note_time
                                ? `Last: ${formatDateOnlyRaw(row.last_work_note_time)} by ${row.last_work_note_by || 'Unknown'} (${formatDays(row.work_notes_days_since)} working days ago)`
                                : 'No human work notes found'
                            }
                          >
                            <Box>{renderScoreBadge(row.work_notes_score)}</Box>
                          </Tooltip>
                        </TableCell>
                        <TableCell align="center">
                          <Tooltip
                            title={
                              row.days_open !== null && row.days_open !== undefined
                                ? `Open for ${formatDays(row.days_open)} working days, excluding weekends`
                                : 'Unknown'
                            }
                          >
                            <Box>{renderScoreBadge(row.aged_score)}</Box>
                          </Tooltip>
                        </TableCell>
                        <TableCell align="center">
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 700,
                              color:
                                row.total_score === 3
                                  ? '#4CAF50'
                                  : row.total_score >= 1
                                    ? '#FF9800'
                                    : '#F44336',
                            }}
                          >
                            {row.total_score}/3
                          </Typography>
                        </TableCell>
                        <TableCell align="center">
                          {renderStatusChip(row.compliance_status)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>

            <TablePagination
              component="div"
              count={resultsTotal}
              page={resultsPage}
              onPageChange={(_, newPage) => setResultsPage(newPage)}
              rowsPerPage={resultsPageSize}
              onRowsPerPageChange={(event) => {
                setResultsPageSize(parseInt(event.target.value, 10));
                setResultsPage(0);
              }}
              rowsPerPageOptions={[10, 25, 50, 100]}
            />
          </Box>
        )}

        {/* Aged Tickets */}
        {activeTab === 1 && (
          <Box>
            <Box sx={{ p: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
              <CalendarTodayIcon sx={{ color: 'text.secondary', fontSize: 20 }} />
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                Filter by Created Date:
              </Typography>

              <TextField
                size="small"
                type="date"
                label="From"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ width: 160 }}
              />

              <TextField
                size="small"
                type="date"
                label="To"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ width: 160 }}
              />

              <Button
                variant="outlined"
                size="small"
                startIcon={<FilterListIcon />}
                onClick={fetchAgedTickets}
              >
                Apply
              </Button>

              {(dateFrom || dateTo) && (
                <Button size="small" onClick={handleClearDateFilter} sx={{ color: 'text.secondary' }}>
                  Clear
                </Button>
              )}

              <Box sx={{ flex: 1 }} />

              <Button
                variant="outlined"
                size="small"
                startIcon={
                  downloadingAgedReport ? (
                    <CircularProgress size={14} />
                  ) : (
                    <DownloadIcon />
                  )
                }
                onClick={handleDownloadAgedTicketsReport}
                disabled={
                  !dashboard?.assessment?.id ||
                  agedLoading ||
                  downloadingAgedReport
                }
                sx={{ whiteSpace: 'nowrap' }}
              >
                {downloadingAgedReport ? 'Downloading...' : 'Download Aged Tickets'}
              </Button>

              <Chip
                label={`${agedTickets.length} aged ticket${agedTickets.length !== 1 ? 's' : ''}`}
                color="error"
                variant="outlined"
                size="small"
              />
            </Box>

            <Divider />

            <TableContainer>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <HeaderCell>Incident #</HeaderCell>
                    <HeaderCell>State</HeaderCell>
                    <HeaderCell>Priority</HeaderCell>
                    <HeaderCell>Assigned To</HeaderCell>
                    <HeaderCell>Assignment Group</HeaderCell>
                    <HeaderCell>Opened Date</HeaderCell>
                    <HeaderCell align="center">Days Open</HeaderCell>
                    <HeaderCell align="center">Score</HeaderCell>
                    <HeaderCell align="center">Status</HeaderCell>
                  </TableRow>
                </TableHead>

                <TableBody>
                  {agedLoading ? (
                    <LoadingRow colSpan={9} />
                  ) : agedTickets.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} align="center" sx={{ py: 4 }}>
                        <Box>
                          <CheckCircleIcon sx={{ fontSize: 40, color: '#4CAF50', mb: 1 }} />
                          <Typography variant="body2" color="text.secondary">
                            No aged tickets found — all tickets are within the {assessment.threshold_aged_days} working-day threshold.
                          </Typography>
                        </Box>
                      </TableCell>
                    </TableRow>
                  ) : (
                    agedTickets.map((row, index) => (
                      <TableRow key={`${row.incident_number}-${index}`} hover>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.8rem' }}>
                          {row.incident_number}
                        </TableCell>
                        <TableCell>
                          <Chip label={row.state} size="small" variant="outlined" sx={{ fontSize: '0.7rem', height: 22 }} />
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.8rem' }}>
                          {row.priority || '—'}
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.8rem' }}>
                          {row.assigned_to || '—'}
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.75rem', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {row.assignment_group || '—'}
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.75rem' }}>
                          {formatDate(row.opened_date)}
                        </TableCell>
                        <TableCell align="center">
                          <Chip
                            label={formatDays(row.days_open || 0)}
                            size="small"
                            sx={{
                              fontWeight: 700,
                              fontSize: '0.75rem',
                              backgroundColor: '#FFC7CE',
                              color: '#F44336',
                            }}
                          />
                        </TableCell>
                        <TableCell align="center">
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 700,
                              color:
                                row.total_score === 3
                                  ? '#4CAF50'
                                  : row.total_score >= 1
                                    ? '#FF9800'
                                    : '#F44336',
                            }}
                          >
                            {row.total_score}/3
                          </Typography>
                        </TableCell>
                        <TableCell align="center">
                          {renderStatusChip(row.compliance_status)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        {/* Work Notes Issues */}
        {activeTab === 2 && (
          <Box>
            <Box
              sx={{
                p: 2,
                display: 'flex',
                gap: 2,
                flexWrap: 'wrap',
                alignItems: 'center',
              }}
            >
              <Alert
                severity="warning"
                variant="outlined"
                sx={{
                  py: 0.5,
                  flex: 1,
                  minWidth: 280,
                }}
              >
                <Typography variant="body2">
                  Showing tickets where work notes were{' '}
                  <strong>
                    not updated within {assessment.threshold_work_notes_days} working days
                  </strong>
                  . Saturday and Sunday are excluded. System-generated messages are excluded.
                </Typography>
              </Alert>

              <Button
                variant="outlined"
                size="small"
                startIcon={
                  downloadingWorkNotesReport ? (
                    <CircularProgress size={14} />
                  ) : (
                    <DownloadIcon />
                  )
                }
                onClick={handleDownloadWorkNotesIssuesReport}
                disabled={
                  !dashboard?.assessment?.id ||
                  workNotesLoading ||
                  downloadingWorkNotesReport
                }
                sx={{ whiteSpace: 'nowrap' }}
              >
                {downloadingWorkNotesReport
                  ? 'Downloading...'
                  : 'Download Work Notes Issues'}
              </Button>
            </Box>

            <TableContainer>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <HeaderCell>Incident #</HeaderCell>
                    <HeaderCell>State</HeaderCell>
                    <HeaderCell>Assigned To</HeaderCell>
                    <HeaderCell>Assignment Group</HeaderCell>
                    <HeaderCell>Opened Date</HeaderCell>
                    <HeaderCell>Last Work Note</HeaderCell>
                    <HeaderCell>Last Updated By</HeaderCell>
                    <HeaderCell align="center">Days Since</HeaderCell>
                    <HeaderCell align="center">Human Notes</HeaderCell>
                    <HeaderCell align="center">Status</HeaderCell>
                  </TableRow>
                </TableHead>

                <TableBody>
                  {workNotesLoading ? (
                    <LoadingRow colSpan={10} />
                  ) : workNotesIssues.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} align="center" sx={{ py: 4 }}>
                        <Box>
                          <CheckCircleIcon sx={{ fontSize: 40, color: '#4CAF50', mb: 1 }} />
                          <Typography variant="body2" color="text.secondary">
                            All tickets have up-to-date work notes.
                          </Typography>
                        </Box>
                      </TableCell>
                    </TableRow>
                  ) : (
                    workNotesIssues.map((row, index) => (
                      <TableRow key={`${row.incident_number}-${index}`} hover>
                        <TableCell sx={{ fontWeight: 600, fontSize: '0.8rem' }}>
                          {row.incident_number}
                        </TableCell>
                        <TableCell>
                          <Chip label={row.state} size="small" variant="outlined" sx={{ fontSize: '0.7rem', height: 22 }} />
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.8rem' }}>
                          {row.assigned_to || '—'}
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.75rem', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {row.assignment_group || '—'}
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.75rem' }}>
                          {formatDate(row.opened_date)}
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.75rem' }}>
                          {row.last_work_note_time ? (
                            formatDateOnlyRaw(row.last_work_note_time)
                          ) : (
                            <Chip
                              label="No Notes"
                              size="small"
                              sx={{
                                fontSize: '0.65rem',
                                height: 20,
                                backgroundColor: '#FFC7CE',
                                color: '#F44336',
                              }}
                            />
                          )}
                        </TableCell>
                        <TableCell sx={{ fontSize: '0.8rem' }}>
                          {row.last_work_note_by || '—'}
                        </TableCell>
                        <TableCell align="center">
                          {row.work_notes_days_since !== null && row.work_notes_days_since !== undefined ? (
                            <Chip
                              label={formatDays(row.work_notes_days_since)}
                              size="small"
                              sx={{
                                fontWeight: 700,
                                fontSize: '0.75rem',
                                backgroundColor:
                                  row.work_notes_days_since > assessment.threshold_work_notes_days
                                    ? '#FFC7CE'
                                    : '#FFEB9C',
                                color:
                                  row.work_notes_days_since > assessment.threshold_work_notes_days
                                    ? '#F44336'
                                    : '#E67E22',
                              }}
                            />
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              —
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="center">
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 600,
                              color: row.human_work_notes_count > 0 ? '#009999' : '#F44336',
                            }}
                          >
                            {row.human_work_notes_count}
                          </Typography>
                        </TableCell>
                        <TableCell align="center">
                          {renderStatusChip(row.compliance_status)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}
      </Card>
    </Box>
  );
}

// ---------------------------------------------------------------------------
// Small presentational helpers
// ---------------------------------------------------------------------------

function HeaderCell({ children, align = 'left' }) {
  return (
    <TableCell align={align} sx={{ fontWeight: 700, fontSize: '0.75rem' }}>
      {children}
    </TableCell>
  );
}

function HeaderTooltip({ label }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.3 }}>
      {label}
      <InfoOutlinedIcon sx={{ fontSize: 12 }} />
    </Box>
  );
}

function LoadingRow({ colSpan }) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} align="center" sx={{ py: 4 }}>
        <CircularProgress size={28} />
      </TableCell>
    </TableRow>
  );
}

function EmptyRow({ colSpan, message }) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} align="center" sx={{ py: 4 }}>
        <Typography variant="body2" color="text.secondary">
          {message}
        </Typography>
      </TableCell>
    </TableRow>
  );
}

function TabLabel({ icon, label, count, danger = false }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      {icon}
      {label}
      <Chip
        label={count}
        size="small"
        sx={{
          height: 20,
          fontSize: '0.7rem',
          backgroundColor: danger ? '#FFC7CE' : undefined,
          color: danger ? '#F44336' : undefined,
        }}
      />
    </Box>
  );
}

function PassFailCounts({ passLabel, failLabel, pass, fail }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <Box sx={{ textAlign: 'center', flex: 1 }}>
        <Typography variant="h5" sx={{ fontWeight: 700, color: '#4CAF50' }}>
          {pass}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {passLabel}
        </Typography>
      </Box>

      <Divider orientation="vertical" flexItem sx={{ mx: 2 }} />

      <Box sx={{ textAlign: 'center', flex: 1 }}>
        <Typography variant="h5" sx={{ fontWeight: 700, color: '#F44336' }}>
          {fail}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {failLabel}
        </Typography>
      </Box>
    </Box>
  );
}

export default TicketCompliancePage;