/**
 * ResultsPage.jsx
 * ===============
 * Detailed assessment results page with:
 *   - Assessment summary header
 *   - Filterable, searchable data grid
 *   - Rating filter chips
 *   - Download and histogram buttons
 *   - Expandable row details
 *
 * Route: /results/:assessmentId
 *
 * Layout:
 *   ┌────────────────────────────────────────┐
 *   │  Assessment Summary Bar               │
 *   ├────────────────────────────────────────┤
 *   │  Filter Bar (search + rating chips)   │
 *   ├────────────────────────────────────────┤
 *   │                                        │
 *   │  Results Data Grid                     │
 *   │  (paginated, sortable)                │
 *   │                                        │
 *   └────────────────────────────────────────┘
 */

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Box,
  Card,
  CardContent,
  Grid,
  Typography,
  Button,
  TextField,
  Chip,
  IconButton,
  Tooltip,
  Skeleton,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  LinearProgress,
  InputAdornment,
} from '@mui/material';

// Icons
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DownloadIcon from '@mui/icons-material/Download';
import ImageIcon from '@mui/icons-material/Image';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import StarIcon from '@mui/icons-material/Star';
import WarningIcon from '@mui/icons-material/Warning';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import InfoIcon from '@mui/icons-material/Info';

import { DataGrid } from '@mui/x-data-grid';

import api from '../api/client';
import { RATING_COLORS, RATING_LABELS } from '../theme';

/**
 * @brief Results page component showing assessment details and data grid.
 * @returns {JSX.Element} Results page with filters and paginated grid.
 */
function ResultsPage() {
  const { assessmentId } = useParams();
  const navigate = useNavigate();

  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [assessment, setAssessment] = useState(null);
  const [results, setResults] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Pagination
  const [page, setPage] = useState(0); // MUI DataGrid uses 0-based
  const [pageSize, setPageSize] = useState(25);

  // Filters
  const [searchText, setSearchText] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [ratingFilter, setRatingFilter] = useState(null);

  // Histogram dialog
  const [histogramOpen, setHistogramOpen] = useState(false);

  // Detail dialog
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);

  // -------------------------------------------------------------------------
  // Fetch results when page, filters change
  // -------------------------------------------------------------------------
  useEffect(() => {
    const fetchResults = async () => {
      setLoading(true);
      setError(null);

      try {
        const data = await api.getResults(assessmentId, {
          page: page + 1, // API uses 1-based
          pageSize: pageSize,
          rating: ratingFilter,
          search: searchText || undefined,
        });

        setAssessment(data.assessment);
        setResults(data.results || []);
        setTotalCount(data.total_count);
        setTotalPages(data.total_pages);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchResults();
  }, [assessmentId, page, pageSize, ratingFilter, searchText]);

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  /**
   * @brief Handle search submission.
   */
  const handleSearch = () => {
    setSearchText(searchInput);
    setPage(0);
  };

  /**
   * @brief Clear search filter.
   */
  const handleClearSearch = () => {
    setSearchInput('');
    setSearchText('');
    setPage(0);
  };

  /**
   * @brief Handle rating chip click.
   * @param {number} rating - Rating value (1-5) or null to clear.
   */
  const handleRatingFilter = (rating) => {
    setRatingFilter(ratingFilter === rating ? null : rating);
    setPage(0);
  };

  /**
   * @brief Handle row click to show detail dialog.
   * @param {Object} params - DataGrid row params.
   */
  const handleRowClick = (params) => {
    setSelectedRow(params.row);
    setDetailOpen(true);
  };

  /**
   * @brief Download the output .xlsx file.
   */
  const handleDownload = async () => {
    try {
      await api.downloadResults(assessmentId);
      toast.success('Download started!');
    } catch (err) {
      toast.error('Download failed: ' + err.message);
    }
  };

  /**
   * @brief Get rating chip color and style.
   * @param {number} rating - Rating value (1-5).
   * @returns {Object} Style object for the chip.
   */
  const getRatingChipStyle = (rating) => ({
    backgroundColor: RATING_COLORS[rating] || '#999',
    color: rating === 3 ? '#333' : '#fff',
    fontWeight: 700,
    fontSize: '0.75rem',
    minWidth: 28,
  });

  /**
   * @brief Get score bar color based on value.
   * @param {number} score - Score between 0 and 1.
   * @returns {string} Color string.
   */
  const getScoreColor = (score) => {
    if (score >= 0.8) return '#43A047';
    if (score >= 0.6) return '#7CB342';
    if (score >= 0.4) return '#FDD835';
    if (score >= 0.2) return '#FB8C00';
    return '#E53935';
  };

  // -------------------------------------------------------------------------
  // DataGrid columns
  // -------------------------------------------------------------------------
  const columns = [
    {
      field: 'incident_number',
      headerName: 'Ticket #',
      width: 140,
      renderCell: (params) => (
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {params.value}
        </Typography>
      ),
    },
    {
      field: 'resolved_by',
      headerName: 'Resolved By',
      width: 140,
      renderCell: (params) => (
        <Typography variant="body2" noWrap>
          {params.value || '—'}
        </Typography>
      ),
    },
    {
      field: 'quality_rating',
      headerName: 'Rating',
      width: 100,
      align: 'center',
      headerAlign: 'center',
      renderCell: (params) => (
        <Chip
          label={params.value}
          size="small"
          sx={getRatingChipStyle(params.value)}
        />
      ),
    },
    {
      field: 'overall_score',
      headerName: 'Score',
      width: 130,
      renderCell: (params) => {
        const score = params.value;
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
            <LinearProgress
              variant="determinate"
              value={score * 100}
              sx={{
                flex: 1,
                height: 6,
                borderRadius: 3,
                backgroundColor: '#E0E3E8',
                '& .MuiLinearProgress-bar': {
                  backgroundColor: getScoreColor(score),
                  borderRadius: 3,
                },
              }}
            />
            <Typography variant="caption" sx={{ fontWeight: 600, minWidth: 35 }}>
              {(score * 100).toFixed(0)}%
            </Typography>
          </Box>
        );
      },
    },
    {
      field: 'completeness',
      headerName: 'Comp.',
      width: 80,
      align: 'center',
      headerAlign: 'center',
      renderCell: (params) => (
        <Typography
          variant="caption"
          sx={{ fontWeight: 600, color: getScoreColor(params.value) }}
        >
          {(params.value * 100).toFixed(0)}%
        </Typography>
      ),
    },
    {
      field: 'length',
      headerName: 'Length',
      width: 80,
      align: 'center',
      headerAlign: 'center',
      renderCell: (params) => (
        <Typography
          variant="caption"
          sx={{ fontWeight: 600, color: getScoreColor(params.value) }}
        >
          {(params.value * 100).toFixed(0)}%
        </Typography>
      ),
    },
    {
      field: 'sentiment',
      headerName: 'Sent.',
      width: 80,
      align: 'center',
      headerAlign: 'center',
      renderCell: (params) => (
        <Typography
          variant="caption"
          sx={{ fontWeight: 600, color: getScoreColor(params.value) }}
        >
          {(params.value * 100).toFixed(0)}%
        </Typography>
      ),
    },
    {
      field: 'keywords',
      headerName: 'Keys.',
      width: 80,
      align: 'center',
      headerAlign: 'center',
      renderCell: (params) => (
        <Typography
          variant="caption"
          sx={{ fontWeight: 600, color: getScoreColor(params.value) }}
        >
          {(params.value * 100).toFixed(0)}%
        </Typography>
      ),
    },
    {
      field: 'grammar',
      headerName: 'Gram.',
      width: 80,
      align: 'center',
      headerAlign: 'center',
      renderCell: (params) => (
        <Typography
          variant="caption"
          sx={{ fontWeight: 600, color: getScoreColor(params.value) }}
        >
          {(params.value * 100).toFixed(0)}%
        </Typography>
      ),
    },
    {
      field: 'needs_improvement',
      headerName: 'Flag',
      width: 70,
      align: 'center',
      headerAlign: 'center',
      renderCell: (params) =>
        params.value ? (
          <Tooltip title="Needs Improvement">
            <WarningIcon sx={{ color: '#FF6B6B', fontSize: 20 }} />
          </Tooltip>
        ) : (
          <Tooltip title="Acceptable">
            <CheckCircleIcon sx={{ color: '#43A047', fontSize: 20 }} />
          </Tooltip>
        ),
    },
    {
      field: 'actions',
      headerName: '',
      width: 50,
      sortable: false,
      renderCell: (params) => (
        <Tooltip title="View Details">
          <IconButton
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedRow(params.row);
              setDetailOpen(true);
            }}
          >
            <InfoIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      ),
    },
  ];

  // -------------------------------------------------------------------------
  // Error state
  // -------------------------------------------------------------------------
  if (error && !assessment) {
    return (
      <Box>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate(-1)}
          sx={{ mb: 2 }}
        >
          Back
        </Button>
        <Alert severity="error">{error}</Alert>
      </Box>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <Box>
      {/* ================================================================= */}
      {/* Back Button                                                       */}
      {/* ================================================================= */}
      <Button
        startIcon={<ArrowBackIcon />}
        onClick={() => navigate(-1)}
        sx={{ mb: 2 }}
      >
        Back
      </Button>

      {/* ================================================================= */}
      {/* Assessment Summary Header                                        */}
      {/* ================================================================= */}
      {loading && !assessment ? (
        <Skeleton variant="rounded" height={120} sx={{ mb: 2, borderRadius: 3 }} />
      ) : assessment ? (
        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ py: 2 }}>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: 2,
              }}
            >
              {/* Left — Assessment info */}
              <Box>
                <Typography variant="h5" sx={{ mb: 0.5 }}>
                  Assessment #{assessment.id}
                </Typography>
                <Typography variant="subtitle2" color="text.secondary">
                  {assessment.team_name} • {assessment.input_filename} •{' '}
                  {new Date(assessment.created_at).toLocaleString()}
                </Typography>
              </Box>

              {/* Right — Action buttons */}
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<DownloadIcon />}
                  onClick={handleDownload}
                >
                  Download .xlsx
                </Button>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<ImageIcon />}
                  onClick={() => setHistogramOpen(true)}
                >
                  Histogram
                </Button>
              </Box>
            </Box>

            {/* Summary stats */}
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid size={{ xs: 6, sm: 2 }}>
                <Typography variant="caption" color="text.secondary">
                  Total Input
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {assessment.total_input_count}
                </Typography>
              </Grid>
              <Grid size={{ xs: 6, sm: 2 }}>
                <Typography variant="caption" color="text.secondary">
                  System Closed
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {assessment.system_closed_count}
                </Typography>
              </Grid>
              <Grid size={{ xs: 6, sm: 2 }}>
                <Typography variant="caption" color="text.secondary">
                  Assessed
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 700, color: '#009999' }}>
                  {assessment.assessed_count}
                </Typography>
              </Grid>
              <Grid size={{ xs: 6, sm: 2 }}>
                <Typography variant="caption" color="text.secondary">
                  Mean Rating
                </Typography>
                <Typography
                  variant="h6"
                  sx={{
                    fontWeight: 700,
                    color: assessment.mean_rating
                      ? RATING_COLORS[Math.round(assessment.mean_rating)]
                      : '#999',
                  }}
                >
                  {assessment.mean_rating?.toFixed(2) ?? 'N/A'}
                </Typography>
              </Grid>
              <Grid size={{ xs: 6, sm: 2 }}>
                <Typography variant="caption" color="text.secondary">
                  Std Dev
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {assessment.std_rating?.toFixed(2) ?? 'N/A'}
                </Typography>
              </Grid>
              <Grid size={{ xs: 6, sm: 2 }}>
                <Typography variant="caption" color="text.secondary">
                  Needs Improvement
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 700, color: '#FF6B6B' }}>
                  {assessment.needs_improvement_count ?? 0}
                  <Typography component="span" variant="caption" sx={{ ml: 0.5 }}>
                    ({assessment.needs_improvement_percent?.toFixed(1) ?? 0}%)
                  </Typography>
                </Typography>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      ) : null}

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
            {/* Search */}
            <TextField
              size="small"
              placeholder="Search tickets, resolver, notes..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch();
              }}
              sx={{ minWidth: 280 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: searchInput ? (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={handleClearSearch}>
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              }}
            />

            <Button
              variant="contained"
              size="small"
              onClick={handleSearch}
              disabled={!searchInput && !searchText}
            >
              Search
            </Button>

            {/* Divider */}
            <Box sx={{ borderLeft: '1px solid #E0E3E8', height: 30 }} />

            {/* Rating filter chips */}
            <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>
              Rating:
            </Typography>
            {[1, 2, 3, 4, 5].map((rating) => (
              <Chip
                key={rating}
                label={`${rating} ★`}
                size="small"
                onClick={() => handleRatingFilter(rating)}
                sx={{
                  ...getRatingChipStyle(rating),
                  opacity: ratingFilter === null || ratingFilter === rating ? 1 : 0.35,
                  cursor: 'pointer',
                  transition: 'opacity 0.2s',
                }}
              />
            ))}

            {/* Active filter indicator */}
            {(ratingFilter || searchText) && (
              <Chip
                label="Clear Filters"
                size="small"
                variant="outlined"
                onDelete={() => {
                  setRatingFilter(null);
                  setSearchInput('');
                  setSearchText('');
                  setPage(0);
                }}
              />
            )}

            {/* Result count */}
            <Box sx={{ ml: 'auto' }}>
              <Typography variant="caption" color="text.secondary">
                {totalCount} results
              </Typography>
            </Box>
          </Box>
        </CardContent>
      </Card>

      {/* ================================================================= */}
      {/* Results Data Grid                                                 */}
      {/* ================================================================= */}
      <Card>
        <Box sx={{ width: '100%' }}>
          <DataGrid
            rows={results}
            columns={columns}
            rowCount={totalCount}
            loading={loading}
            pageSizeOptions={[10, 25, 50, 100]}
            paginationModel={{ page, pageSize }}
            paginationMode="server"
            onPaginationModelChange={(model) => {
              setPage(model.page);
              setPageSize(model.pageSize);
            }}
            onRowClick={handleRowClick}
            disableRowSelectionOnClick
            autoHeight
            sx={{
              border: 'none',
              cursor: 'pointer',
              '& .MuiDataGrid-row:hover': {
                backgroundColor: 'rgba(0, 153, 153, 0.04)',
              },
            }}
            slotProps={{
              loadingOverlay: {
                variant: 'linear-progress',
              },
            }}
          />
        </Box>
      </Card>

      {/* ================================================================= */}
      {/* Histogram Dialog                                                  */}
      {/* ================================================================= */}
      <Dialog
        open={histogramOpen}
        onClose={() => setHistogramOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Rating Distribution Histogram</DialogTitle>
        <DialogContent>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              minHeight: 300,
            }}
          >
            <img
              src={api.getHistogramUrl(assessmentId)}
              alt="Rating Distribution Histogram"
              style={{
                maxWidth: '100%',
                maxHeight: 500,
                borderRadius: 8,
              }}
              onError={(e) => {
                e.target.style.display = 'none';
                e.target.parentElement.innerHTML =
                  '<p style="color: #999;">Histogram not available</p>';
              }}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistogramOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* ================================================================= */}
      {/* Detail Dialog                                                     */}
      {/* ================================================================= */}
      <Dialog
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        {selectedRow && (
          <>
            <DialogTitle>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                Ticket: {selectedRow.incident_number}
                <Chip
                  label={`Rating: ${selectedRow.quality_rating}`}
                  size="small"
                  sx={getRatingChipStyle(selectedRow.quality_rating)}
                />
                {selectedRow.needs_improvement && (
                  <Chip
                    label="Needs Improvement"
                    size="small"
                    sx={{ backgroundColor: '#FFEBEE', color: '#E53935' }}
                  />
                )}
              </Box>
            </DialogTitle>
            <DialogContent dividers>
              {/* Scores */}
              <Typography
                variant="subtitle2"
                sx={{ fontWeight: 700, mb: 1.5 }}
              >
                Quality Scores
              </Typography>
              <Grid container spacing={1.5} sx={{ mb: 3 }}>
                {[
                  { label: 'Overall', value: selectedRow.overall_score },
                  { label: 'Completeness', value: selectedRow.completeness },
                  { label: 'Length', value: selectedRow.length },
                  { label: 'Sentiment', value: selectedRow.sentiment },
                  { label: 'Keywords', value: selectedRow.keywords },
                  { label: 'Grammar', value: selectedRow.grammar },
                ].map((item) => (
                  <Grid size={{ xs: 6, sm: 4 }} key={item.label}>
                    <Box
                      sx={{
                        textAlign: 'center',
                        p: 1.5,
                        borderRadius: 2,
                        backgroundColor: '#F8F9FA',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary">
                        {item.label}
                      </Typography>
                      <Typography
                        variant="h6"
                        sx={{
                          fontWeight: 700,
                          color: getScoreColor(item.value),
                        }}
                      >
                        {(item.value * 100).toFixed(0)}%
                      </Typography>
                    </Box>
                  </Grid>
                ))}
              </Grid>

              {/* Resolved by */}
              {selectedRow.resolved_by && (
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                    Resolved By
                  </Typography>
                  <Typography variant="body2">
                    {selectedRow.resolved_by}
                  </Typography>
                </Box>
              )}

              {/* Resolution notes */}
              {selectedRow.resolution_notes && (
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                    Resolution Notes
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      backgroundColor: '#F8F9FA',
                      p: 2,
                      borderRadius: 2,
                      whiteSpace: 'pre-wrap',
                      maxHeight: 200,
                      overflow: 'auto',
                    }}
                  >
                    {selectedRow.resolution_notes}
                  </Typography>
                </Box>
              )}

              {/* Issues */}
              {selectedRow.issues && (
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                    Issues Found
                  </Typography>
                  <Alert severity="warning" sx={{ fontSize: '0.8rem' }}>
                    {selectedRow.issues}
                  </Alert>
                </Box>
              )}

              {/* Reopen info */}
              {selectedRow.reopen_info && (
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                    Re-opening Info
                  </Typography>
                  <Typography variant="body2">
                    {selectedRow.reopen_info}
                  </Typography>
                </Box>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDetailOpen(false)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
}

export default ResultsPage;