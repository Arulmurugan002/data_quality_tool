/**
 * HistoryPage.jsx
 * ===============
 * Assessment history page with filterable table,
 * summary stats, and trend chart.
 *
 * Features:
 *   - Filter by team, status, date range
 *   - Summary cards (total runs, avg rating, etc.)
 *   - History table with status badges
 *   - Click row to view results
 *   - Delete assessment with confirmation
 *
 * Layout:
 *   ┌────────────────────────────────────────┐
 *   │  Summary Cards (4 stats)              │
 *   ├────────────────────────────────────────┤
 *   │  Filter Bar                           │
 *   ├────────────────────────────────────────┤
 *   │                                        │
 *   │  History Table                         │
 *   │  (clickable rows → results page)       │
 *   │                                        │
 *   └────────────────────────────────────────┘
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Chip,
  Skeleton,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  TextField,
} from '@mui/material';

// Icons
import HistoryIcon from '@mui/icons-material/History';
import DeleteIcon from '@mui/icons-material/Delete';
import VisibilityIcon from '@mui/icons-material/Visibility';
import DownloadIcon from '@mui/icons-material/Download';
import RefreshIcon from '@mui/icons-material/Refresh';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StarIcon from '@mui/icons-material/Star';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';

import api from '../api/client';
import { RATING_COLORS } from '../theme';

/**
 * @brief History page component.
 * @returns {JSX.Element} Assessment history with filters and table.
 */
function HistoryPage() {
  const navigate = useNavigate();

  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [summary, setSummary] = useState(null);
  const [teams, setTeams] = useState([]);

  // Filters
  const [teamFilter, setTeamFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Delete confirmation
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // -------------------------------------------------------------------------
  // Fetch teams on mount
  // -------------------------------------------------------------------------
  useEffect(() => {
    const fetchTeams = async () => {
      try {
        const data = await api.getTeams();
        setTeams(data || []);
      } catch (err) {
        console.error('Failed to fetch teams:', err);
      }
    };
    fetchTeams();
  }, []);

  // -------------------------------------------------------------------------
  // Fetch history and summary
  // -------------------------------------------------------------------------
  useEffect(() => {
    fetchHistory();
    fetchSummary();
  }, [teamFilter, statusFilter, dateFrom, dateTo]);

  /**
   * @brief Fetch assessment history from API.
   */
  const fetchHistory = async () => {
    setLoading(true);
    setError(null);

    try {
      const params = {};
      if (teamFilter !== 'all') params.team_id = teamFilter;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      params.limit = 100;

      const data = await api.getHistory(params);
      setAssessments(data.assessments || []);
      setTotalCount(data.total_count || 0);
    } catch (err) {
      setError(err.message);
      setAssessments([]);
    } finally {
      setLoading(false);
    }
  };

  /**
   * @brief Fetch history summary stats.
   */
  const fetchSummary = async () => {
    try {
      const data = await api.getHistorySummary();
      setSummary(data);
    } catch (err) {
      console.error('Failed to fetch summary:', err);
    }
  };

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  /**
   * @brief Open delete confirmation dialog.
   * @param {Object} assessment - The assessment to delete.
   * @param {Event} e - Click event (to stop propagation).
   */
  const handleDeleteClick = (assessment, e) => {
    e.stopPropagation();
    setDeleteTarget(assessment);
    setDeleteDialogOpen(true);
  };

  /**
   * @brief Confirm and execute deletion.
   */
  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    try {
      await api.deleteAssessment(deleteTarget.id);
      toast.success(`Assessment #${deleteTarget.id} deleted successfully.`);
      setDeleteDialogOpen(false);
      setDeleteTarget(null);
      // Refresh data
      fetchHistory();
      fetchSummary();
    } catch (err) {
      toast.error('Delete failed: ' + err.message);
    } finally {
      setDeleting(false);
    }
  };

  /**
   * @brief Download results for an assessment.
   * @param {number} assessmentId - The assessment ID.
   * @param {Event} e - Click event (to stop propagation).
   */
  const handleDownload = async (assessmentId, e) => {
    e.stopPropagation();
    try {
      await api.downloadResults(assessmentId);
      toast.success('Download started!');
    } catch (err) {
      toast.error('Download failed: ' + err.message);
    }
  };

  /**
   * @brief Clear all filters.
   */
  const handleClearFilters = () => {
    setTeamFilter('all');
    setStatusFilter('all');
    setDateFrom('');
    setDateTo('');
  };

  /**
   * @brief Get status chip props.
   * @param {string} status - Assessment status.
   * @returns {Object} Props for the status Chip.
   */
  const getStatusChip = (status) => {
    switch (status) {
      case 'completed':
        return {
          label: 'Completed',
          icon: <CheckCircleIcon />,
          color: 'success',
        };
      case 'failed':
        return {
          label: 'Failed',
          icon: <ErrorIcon />,
          color: 'error',
        };
      case 'running':
        return {
          label: 'Running',
          icon: <PlayArrowIcon />,
          color: 'primary',
        };
      case 'pending':
        return {
          label: 'Pending',
          icon: <HourglassEmptyIcon />,
          color: 'default',
        };
      default:
        return {
          label: status,
          color: 'default',
        };
    }
  };

  /**
   * @brief Format date for display.
   * @param {string} dateStr - ISO date string.
   * @returns {string} Formatted date string.
   */
  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Check if any filter is active
  const hasActiveFilters =
    teamFilter !== 'all' || statusFilter !== 'all' || dateFrom || dateTo;

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <Box>
      {/* ================================================================= */}
      {/* Page Header                                                       */}
      {/* ================================================================= */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          mb: 3,
          flexWrap: 'wrap',
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="h4" gutterBottom sx={{ mb: 0.5 }}>
            Assessment History
          </Typography>
          <Typography variant="subtitle1">
            View and manage past assessments
          </Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          onClick={() => {
            fetchHistory();
            fetchSummary();
          }}
        >
          Refresh
        </Button>
      </Box>

      {/* ================================================================= */}
      {/* Summary Cards                                                     */}
      {/* ================================================================= */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 2, textAlign: 'center' }}>
              <HistoryIcon sx={{ color: '#003366', fontSize: 28, mb: 0.5 }} />
              <Typography variant="caption" color="text.secondary" display="block">
                Total Runs
              </Typography>
              <Typography variant="h5" sx={{ fontWeight: 700, color: '#003366' }}>
                {summary?.total_assessments ?? 0}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 2, textAlign: 'center' }}>
              <CheckCircleIcon sx={{ color: '#43A047', fontSize: 28, mb: 0.5 }} />
              <Typography variant="caption" color="text.secondary" display="block">
                Completed
              </Typography>
              <Typography variant="h5" sx={{ fontWeight: 700, color: '#43A047' }}>
                {summary?.completed_assessments ?? 0}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 2, textAlign: 'center' }}>
              <StarIcon sx={{ color: '#FFB347', fontSize: 28, mb: 0.5 }} />
              <Typography variant="caption" color="text.secondary" display="block">
                Avg Rating
              </Typography>
              <Typography variant="h5" sx={{ fontWeight: 700, color: '#FFB347' }}>
                {summary?.overall_avg_rating?.toFixed(2) ?? 'N/A'}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 6, sm: 3 }}>
          <Card>
            <CardContent sx={{ py: 2, textAlign: 'center' }}>
              <ErrorIcon sx={{ color: '#FF6B6B', fontSize: 28, mb: 0.5 }} />
              <Typography variant="caption" color="text.secondary" display="block">
                Failed
              </Typography>
              <Typography variant="h5" sx={{ fontWeight: 700, color: '#FF6B6B' }}>
                {summary?.failed_assessments ?? 0}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* ================================================================= */}
      {/* Filter Bar                                                        */}
      {/* ================================================================= */}
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ py: 2 }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 2,
              flexWrap: 'wrap',
            }}
          >
            {/* Team filter */}
            <FormControl size="small" sx={{ minWidth: 160 }}>
              <InputLabel>Team</InputLabel>
              <Select
                value={teamFilter}
                label="Team"
                onChange={(e) => setTeamFilter(e.target.value)}
              >
                <MenuItem value="all">All Teams</MenuItem>
                {teams.map((team) => (
                  <MenuItem key={team.team_id} value={team.team_id}>
                    {team.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {/* Status filter */}
            <FormControl size="small" sx={{ minWidth: 140 }}>
              <InputLabel>Status</InputLabel>
              <Select
                value={statusFilter}
                label="Status"
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="all">All Status</MenuItem>
                <MenuItem value="completed">Completed</MenuItem>
                <MenuItem value="failed">Failed</MenuItem>
                <MenuItem value="running">Running</MenuItem>
                <MenuItem value="pending">Pending</MenuItem>
              </Select>
            </FormControl>

            {/* Date from */}
            <TextField
              size="small"
              type="date"
              label="From"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={{ width: 160 }}
            />

            {/* Date to */}
            <TextField
              size="small"
              type="date"
              label="To"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={{ width: 160 }}
            />

            {/* Clear filters */}
            {hasActiveFilters && (
              <Chip
                label="Clear Filters"
                size="small"
                variant="outlined"
                onDelete={handleClearFilters}
              />
            )}

            {/* Count */}
            <Box sx={{ ml: 'auto' }}>
              <Typography variant="caption" color="text.secondary">
                {totalCount} assessments
              </Typography>
            </Box>
          </Box>
        </CardContent>
      </Card>

      {/* ================================================================= */}
      {/* Error Alert                                                       */}
      {/* ================================================================= */}
      {error && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {error === 'Cannot connect to server. Is the backend running?'
            ? error
            : 'No assessment history found. Run an assessment to get started.'}
        </Alert>
      )}

      {/* ================================================================= */}
      {/* History Table                                                     */}
      {/* ================================================================= */}
      <Card>
        {loading ? (
          <Box sx={{ p: 3 }}>
            {[...Array(5)].map((_, i) => (
              <Skeleton
                key={i}
                variant="rounded"
                height={50}
                sx={{ mb: 1, borderRadius: 2 }}
              />
            ))}
          </Box>
        ) : assessments.length === 0 ? (
          <CardContent>
            <Box
              sx={{
                textAlign: 'center',
                py: 6,
              }}
            >
              <HistoryIcon
                sx={{ fontSize: 64, color: 'text.secondary', opacity: 0.3, mb: 2 }}
              />
              <Typography variant="h6" color="text.secondary" gutterBottom>
                No Assessments Found
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                {hasActiveFilters
                  ? 'No assessments match your filters. Try adjusting the filters.'
                  : 'Run your first assessment to see history here.'}
              </Typography>
              {!hasActiveFilters && (
                <Button
                  variant="contained"
                  onClick={() => navigate('/assess')}
                >
                  Run Assessment
                </Button>
              )}
            </Box>
          </CardContent>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>ID</TableCell>
                  <TableCell>Team</TableCell>
                  <TableCell>Input File</TableCell>
                  <TableCell align="center">Total</TableCell>
                  <TableCell align="center">Assessed</TableCell>
                  <TableCell align="center">Mean Rating</TableCell>
                  <TableCell align="center">Needs Improv.</TableCell>
                  <TableCell align="center">Status</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {assessments.map((assessment) => {
                  const statusChip = getStatusChip(assessment.status);
                  return (
                    <TableRow
                      key={assessment.id}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() => {
                        if (assessment.status === 'completed') {
                          navigate(`/results/${assessment.id}`);
                        }
                      }}
                    >
                      {/* ID */}
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          #{assessment.id}
                        </Typography>
                      </TableCell>

                      {/* Team */}
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {assessment.team_name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {assessment.team_id}
                        </Typography>
                      </TableCell>

                      {/* Input file */}
                      <TableCell>
                        <Typography variant="body2" noWrap sx={{ maxWidth: 180 }}>
                          {assessment.input_filename}
                        </Typography>
                      </TableCell>

                      {/* Total */}
                      <TableCell align="center">
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {assessment.total_input_count}
                        </Typography>
                      </TableCell>

                      {/* Assessed */}
                      <TableCell align="center">
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 600, color: '#009999' }}
                        >
                          {assessment.assessed_count}
                        </Typography>
                      </TableCell>

                      {/* Mean Rating */}
                      <TableCell align="center">
                        {assessment.mean_rating ? (
                          <Chip
                            label={assessment.mean_rating.toFixed(2)}
                            size="small"
                            sx={{
                              backgroundColor:
                                RATING_COLORS[Math.round(assessment.mean_rating)] ||
                                '#999',
                              color:
                                Math.round(assessment.mean_rating) === 3
                                  ? '#333'
                                  : '#fff',
                              fontWeight: 700,
                              fontSize: '0.75rem',
                            }}
                          />
                        ) : (
                          <Typography variant="caption" color="text.secondary">
                            N/A
                          </Typography>
                        )}
                      </TableCell>

                      {/* Needs Improvement */}
                      <TableCell align="center">
                        {assessment.needs_improvement_count != null ? (
                          <Typography variant="body2">
                            <strong>{assessment.needs_improvement_count}</strong>
                            <Typography
                              component="span"
                              variant="caption"
                              color="text.secondary"
                              sx={{ ml: 0.5 }}
                            >
                              ({assessment.needs_improvement_percent?.toFixed(1)}%)
                            </Typography>
                          </Typography>
                        ) : (
                          <Typography variant="caption" color="text.secondary">
                            —
                          </Typography>
                        )}
                      </TableCell>

                      {/* Status */}
                      <TableCell align="center">
                        <Chip
                          label={statusChip.label}
                          icon={statusChip.icon}
                          color={statusChip.color}
                          size="small"
                          variant="outlined"
                        />
                      </TableCell>

                      {/* Date */}
                      <TableCell>
                        <Typography variant="caption">
                          {formatDate(assessment.created_at)}
                        </Typography>
                      </TableCell>

                      {/* Actions */}
                      <TableCell align="center">
                        <Box
                          sx={{
                            display: 'flex',
                            gap: 0.5,
                            justifyContent: 'center',
                          }}
                        >
                          {assessment.status === 'completed' && (
                            <>
                              <Tooltip title="View Results">
                                <IconButton
                                  size="small"
                                  color="primary"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(`/results/${assessment.id}`);
                                  }}
                                >
                                  <VisibilityIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Download .xlsx">
                                <IconButton
                                  size="small"
                                  onClick={(e) =>
                                    handleDownload(assessment.id, e)
                                  }
                                >
                                  <DownloadIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </>
                          )}
                          <Tooltip title="Delete">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={(e) => handleDeleteClick(assessment, e)}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {/* ================================================================= */}
      {/* Per-Team Summary (below table)                                    */}
      {/* ================================================================= */}
      {summary?.teams?.length > 0 && (
        <Card sx={{ mt: 2.5 }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Per-Team Summary
            </Typography>
            <Grid container spacing={2}>
              {summary.teams.map((team) => (
                <Grid size={{ xs: 12, sm: 6, md: 4 }} key={team.team_id}>
                  <Card
                    variant="outlined"
                    sx={{
                      backgroundColor: 'rgba(0, 153, 153, 0.03)',
                      borderColor: 'divider',
                    }}
                  >
                    <CardContent sx={{ py: 2 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                        {team.team_name}
                      </Typography>
                      <Grid container spacing={1}>
                        <Grid size={{ xs: 4 }}>
                          <Typography variant="caption" color="text.secondary">
                            Runs
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {team.total_runs}
                          </Typography>
                        </Grid>
                        <Grid size={{ xs: 4 }}>
                          <Typography variant="caption" color="text.secondary">
                            Avg Rating
                          </Typography>
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 700,
                              color: team.avg_rating
                                ? RATING_COLORS[Math.round(team.avg_rating)]
                                : '#999',
                            }}
                          >
                            {team.avg_rating?.toFixed(2) ?? 'N/A'}
                          </Typography>
                        </Grid>
                        <Grid size={{ xs: 4 }}>
                          <Typography variant="caption" color="text.secondary">
                            Assessed
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {team.total_assessed}
                          </Typography>
                        </Grid>
                      </Grid>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ mt: 1, display: 'block' }}
                      >
                        Last run: {formatDate(team.last_run)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
          </CardContent>
        </Card>
      )}

      {/* ================================================================= */}
      {/* Delete Confirmation Dialog                                        */}
      {/* ================================================================= */}
      <Dialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
      >
        <DialogTitle>Delete Assessment</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete{' '}
            <strong>Assessment #{deleteTarget?.id}</strong> (
            {deleteTarget?.team_name})?
            <br />
            <br />
            This will permanently remove the assessment and all its results.
            This action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setDeleteDialogOpen(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button
            onClick={handleDeleteConfirm}
            color="error"
            variant="contained"
            disabled={deleting}
          >
            {deleting ? 'Deleting...' : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default HistoryPage;