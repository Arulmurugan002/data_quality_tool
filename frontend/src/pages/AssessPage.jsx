/**
 * AssessPage.jsx
 * ==============
 * Upload & Run Assessment page.
 * Three-step workflow:
 *   Step 1: Select team
 *   Step 2: Upload input file (drag & drop)
 *   Step 3: Run assessment & view progress
 *
 * Layout:
 *   ┌────────────────────────────────────────┐
 *   │  Step Indicator (1 → 2 → 3)           │
 *   ├────────────────────────────────────────┤
 *   │                                        │
 *   │  Step Content (team / upload / run)     │
 *   │                                        │
 *   ├────────────────────────────────────────┤
 *   │  Assessment Result Summary (if done)   │
 *   └────────────────────────────────────────┘
 */

import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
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
  Stepper,
  Step,
  StepLabel,
  LinearProgress,
  Alert,
  Chip,
  Divider,
  CircularProgress,
} from '@mui/material';

// Icons
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';
import VisibilityIcon from '@mui/icons-material/Visibility';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import DownloadIcon from '@mui/icons-material/Download';
import ErrorIcon from '@mui/icons-material/Error';

import api from '../api/client';
import { RATING_COLORS } from '../theme';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STEPS = ['Select Team', 'Upload File', 'Run Assessment'];

const ALLOWED_EXTENSIONS = ['.csv', '.xlsx', '.xls'];

/**
 * @brief Assess page component with 3-step workflow.
 * @returns {JSX.Element} Assessment workflow page.
 */
function AssessPage() {
  const navigate = useNavigate();

  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------
  const [activeStep, setActiveStep] = useState(0);
  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState(null); // null | 'uploading' | 'uploaded' | 'error'
  const [uploadResponse, setUploadResponse] = useState(null);
  const [assessStatus, setAssessStatus] = useState(null); // null | 'running' | 'completed' | 'error'
  const [assessResult, setAssessResult] = useState(null);
  const [assessError, setAssessError] = useState(null);
  const [teamsLoading, setTeamsLoading] = useState(true);

  // -------------------------------------------------------------------------
  // Fetch teams on mount
  // -------------------------------------------------------------------------
  useEffect(() => {
    const fetchTeams = async () => {
      try {
        const data = await api.getTeams();
        // Filter only enabled teams
        const enabledTeams = (data || []).filter((t) => t.enabled);
        setTeams(enabledTeams);
      } catch (err) {
        toast.error('Failed to load teams: ' + err.message);
      } finally {
        setTeamsLoading(false);
      }
    };
    fetchTeams();
  }, []);

  // -------------------------------------------------------------------------
  // Dropzone configuration
  // -------------------------------------------------------------------------
  const onDrop = useCallback((acceptedFiles, rejectedFiles) => {
    if (rejectedFiles.length > 0) {
      toast.error('Invalid file. Please upload .csv, .xlsx, or .xls files only.');
      return;
    }

    if (acceptedFiles.length > 0) {
      setSelectedFile(acceptedFiles[0]);
      setUploadStatus(null);
      setUploadResponse(null);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/csv': ['.csv'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
    },
    maxFiles: 1,
    maxSize: 50 * 1024 * 1024, // 50 MB
  });

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  /**
   * @brief Handle team selection and move to step 2.
   */
  const handleTeamSelect = () => {
    if (!selectedTeam) {
      toast.error('Please select a team');
      return;
    }
    setActiveStep(1);
  };

  /**
   * @brief Upload the selected file to the backend.
   */
  const handleUpload = async () => {
    if (!selectedFile) {
      toast.error('Please select a file first');
      return;
    }

    setUploadStatus('uploading');

    try {
      const response = await api.uploadFile(selectedTeam, selectedFile);
      setUploadStatus('uploaded');
      setUploadResponse(response);
      setActiveStep(2);
      toast.success(`File "${selectedFile.name}" uploaded successfully!`);
    } catch (err) {
      setUploadStatus('error');
      toast.error('Upload failed: ' + err.message);
    }
  };

  /**
   * @brief Run the assessment pipeline.
   */
  const handleRunAssessment = async () => {
    setAssessStatus('running');
    setAssessError(null);

    try {
      const result = await api.runAssessment(
        selectedTeam,
        selectedFile?.name || null
      );
      setAssessStatus('completed');
      setAssessResult(result);
      toast.success(
        `Assessment completed! ${result.assessed_count} tickets assessed.`
      );
    } catch (err) {
      setAssessStatus('error');
      setAssessError(err.message);
      toast.error('Assessment failed: ' + err.message);
    }
  };

  /**
   * @brief Reset the entire workflow.
   */
  const handleReset = () => {
    setActiveStep(0);
    setSelectedTeam('');
    setSelectedFile(null);
    setUploadStatus(null);
    setUploadResponse(null);
    setAssessStatus(null);
    setAssessResult(null);
    setAssessError(null);
  };

  /**
   * @brief Format file size for display.
   * @param {number} bytes - File size in bytes.
   * @returns {string} Formatted file size string.
   */
  const formatFileSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  /**
   * @brief Get the rating color for a given rating value.
   * @param {number} rating - Rating value (1-5).
   * @returns {string} Hex color string.
   */
  const getRatingColor = (rating) => {
    const rounded = Math.round(rating);
    return RATING_COLORS[rounded] || '#999';
  };

  // -------------------------------------------------------------------------
  // Get selected team info
  // -------------------------------------------------------------------------
  const selectedTeamInfo = teams.find((t) => t.team_id === selectedTeam);

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <Box>
      {/* ================================================================= */}
      {/* Page Header                                                       */}
      {/* ================================================================= */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" gutterBottom sx={{ mb: 0.5 }}>
          Run Assessment
        </Typography>
        <Typography variant="subtitle1">
          Upload an input file and run quality assessment
        </Typography>
      </Box>

      {/* ================================================================= */}
      {/* Stepper                                                           */}
      {/* ================================================================= */}
      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ py: 3 }}>
          <Stepper activeStep={activeStep} alternativeLabel>
            {STEPS.map((label, index) => (
              <Step key={label} completed={index < activeStep}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>
        </CardContent>
      </Card>

      {/* ================================================================= */}
      {/* Step 1: Select Team                                               */}
      {/* ================================================================= */}
      {activeStep === 0 && (
        <Card>
          <CardContent sx={{ p: 4 }}>
            <Typography variant="h6" gutterBottom>
              Select Team
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Choose the team whose data you want to assess.
            </Typography>

            {teamsLoading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress />
              </Box>
            ) : teams.length === 0 ? (
              <Alert severity="warning">
                No enabled teams found. Go to Configuration to add or enable teams.
              </Alert>
            ) : (
              <>
                <FormControl fullWidth sx={{ mb: 3 }}>
                  <InputLabel>Team</InputLabel>
                  <Select
                    value={selectedTeam}
                    label="Team"
                    onChange={(e) => setSelectedTeam(e.target.value)}
                  >
                    {teams.map((team) => (
                      <MenuItem key={team.team_id} value={team.team_id}>
                        <Box>
                          <Typography variant="body1" sx={{ fontWeight: 600 }}>
                            {team.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            ID: {team.team_id} • Input: {team.input_file}
                          </Typography>
                        </Box>
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                {/* Team info card */}
                {selectedTeamInfo && (
                  <Card
                    variant="outlined"
                    sx={{
                      mb: 3,
                      backgroundColor: 'rgba(0, 153, 153, 0.04)',
                      borderColor: 'primary.light',
                    }}
                  >
                    <CardContent sx={{ py: 2 }}>
                      <Grid container spacing={2}>
                        <Grid size={{ xs: 6, sm: 3 }}>
                          <Typography variant="caption" color="text.secondary">
                            Team Name
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {selectedTeamInfo.name}
                          </Typography>
                        </Grid>
                        <Grid size={{ xs: 6, sm: 3 }}>
                          <Typography variant="caption" color="text.secondary">
                            Default Input File
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {selectedTeamInfo.input_file}
                          </Typography>
                        </Grid>
                        <Grid size={{ xs: 6, sm: 3 }}>
                          <Typography variant="caption" color="text.secondary">
                            Column to Assess
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {selectedTeamInfo.column_name}
                          </Typography>
                        </Grid>
                        <Grid size={{ xs: 6, sm: 3 }}>
                          <Typography variant="caption" color="text.secondary">
                            Re-open Check
                          </Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {selectedTeamInfo.check_reopen_info ? 'Yes' : 'No'}
                          </Typography>
                        </Grid>
                      </Grid>
                    </CardContent>
                  </Card>
                )}

                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button
                    variant="contained"
                    size="large"
                    onClick={handleTeamSelect}
                    disabled={!selectedTeam}
                  >
                    Next — Upload File
                  </Button>
                </Box>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* ================================================================= */}
      {/* Step 2: Upload File                                               */}
      {/* ================================================================= */}
      {activeStep === 1 && (
        <Card>
          <CardContent sx={{ p: 4 }}>
            <Typography variant="h6" gutterBottom>
              Upload Input File
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Team: <strong>{selectedTeamInfo?.name}</strong>
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Upload a .csv, .xlsx, or .xls file containing ticket data.
            </Typography>

            {/* Dropzone */}
            <Box
              {...getRootProps()}
              sx={{
                border: '2px dashed',
                borderColor: isDragActive
                  ? 'primary.main'
                  : selectedFile
                  ? 'success.main'
                  : 'divider',
                borderRadius: 3,
                p: 5,
                textAlign: 'center',
                cursor: 'pointer',
                backgroundColor: isDragActive
                  ? 'rgba(0, 153, 153, 0.05)'
                  : selectedFile
                  ? 'rgba(76, 175, 80, 0.04)'
                  : 'transparent',
                transition: 'all 0.2s ease',
                '&:hover': {
                  borderColor: 'primary.main',
                  backgroundColor: 'rgba(0, 153, 153, 0.03)',
                },
                mb: 3,
              }}
            >
              <input {...getInputProps()} />

              {selectedFile ? (
                <Box>
                  <InsertDriveFileIcon
                    sx={{ fontSize: 48, color: 'success.main', mb: 1 }}
                  />
                  <Typography variant="h6" sx={{ fontWeight: 600 }}>
                    {selectedFile.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {formatFileSize(selectedFile.size)} • Click or drag to replace
                  </Typography>
                </Box>
              ) : (
                <Box>
                  <CloudUploadIcon
                    sx={{ fontSize: 48, color: 'text.secondary', mb: 1, opacity: 0.5 }}
                  />
                  <Typography variant="h6" color="text.secondary">
                    {isDragActive
                      ? 'Drop the file here...'
                      : 'Drag & drop a file here'}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    or click to browse • Supports {ALLOWED_EXTENSIONS.join(', ')} • Max 50 MB
                  </Typography>
                </Box>
              )}
            </Box>

            {/* Upload progress */}
            {uploadStatus === 'uploading' && (
              <Box sx={{ mb: 3 }}>
                <LinearProgress sx={{ borderRadius: 2 }} />
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ mt: 1, display: 'block' }}
                >
                  Uploading file...
                </Typography>
              </Box>
            )}

            {/* Upload error */}
            {uploadStatus === 'error' && (
              <Alert severity="error" sx={{ mb: 3 }}>
                Upload failed. Please try again.
              </Alert>
            )}

            {/* Action buttons */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Button
                variant="outlined"
                onClick={() => {
                  setActiveStep(0);
                  setSelectedFile(null);
                  setUploadStatus(null);
                }}
              >
                Back
              </Button>
              <Button
                variant="contained"
                size="large"
                startIcon={<CloudUploadIcon />}
                onClick={handleUpload}
                disabled={!selectedFile || uploadStatus === 'uploading'}
              >
                {uploadStatus === 'uploading' ? 'Uploading...' : 'Upload & Continue'}
              </Button>
            </Box>
          </CardContent>
        </Card>
      )}

      {/* ================================================================= */}
      {/* Step 3: Run Assessment                                            */}
      {/* ================================================================= */}
      {activeStep === 2 && (
        <Card>
          <CardContent sx={{ p: 4 }}>
            <Typography variant="h6" gutterBottom>
              Run Assessment
            </Typography>

            {/* Summary before running */}
            <Card
              variant="outlined"
              sx={{
                mb: 3,
                backgroundColor: 'rgba(0, 153, 153, 0.04)',
                borderColor: 'primary.light',
              }}
            >
              <CardContent sx={{ py: 2 }}>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Typography variant="caption" color="text.secondary">
                      Team
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {selectedTeamInfo?.name}
                    </Typography>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Typography variant="caption" color="text.secondary">
                      File
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {selectedFile?.name}
                    </Typography>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <Typography variant="caption" color="text.secondary">
                      Size
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {selectedFile ? formatFileSize(selectedFile.size) : 'N/A'}
                    </Typography>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>

            {/* Assessment running state */}
            {assessStatus === 'running' && (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <CircularProgress size={60} thickness={4} sx={{ mb: 2 }} />
                <Typography variant="h6" gutterBottom>
                  Assessment in Progress...
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Analyzing tickets, scoring quality, generating reports.
                  This may take a few moments.
                </Typography>
                <LinearProgress sx={{ mt: 3, mx: 'auto', maxWidth: 400, borderRadius: 2 }} />
              </Box>
            )}

            {/* Assessment error */}
            {assessStatus === 'error' && (
              <Alert
                severity="error"
                sx={{ mb: 3 }}
                icon={<ErrorIcon />}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  Assessment Failed
                </Typography>
                <Typography variant="body2">
                  {assessError || 'An unexpected error occurred.'}
                </Typography>
              </Alert>
            )}

            {/* Assessment completed */}
            {assessStatus === 'completed' && assessResult && (
              <Box>
                {/* Success banner */}
                <Alert
                  severity="success"
                  sx={{ mb: 3 }}
                  icon={<CheckCircleIcon />}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                    Assessment Completed Successfully!
                  </Typography>
                  <Typography variant="body2">
                    {assessResult.assessed_count} tickets assessed out of{' '}
                    {assessResult.total_input_count} total.
                  </Typography>
                </Alert>

                {/* Result summary cards */}
                <Grid container spacing={2} sx={{ mb: 3 }}>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
                      <Typography variant="caption" color="text.secondary">
                        Total Input
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 700, color: '#003366' }}>
                        {assessResult.total_input_count}
                      </Typography>
                    </Card>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
                      <Typography variant="caption" color="text.secondary">
                        Assessed
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 700, color: '#009999' }}>
                        {assessResult.assessed_count}
                      </Typography>
                    </Card>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
                      <Typography variant="caption" color="text.secondary">
                        Mean Rating
                      </Typography>
                      <Typography
                        variant="h5"
                        sx={{
                          fontWeight: 700,
                          color: assessResult.mean_rating
                            ? getRatingColor(assessResult.mean_rating)
                            : '#999',
                        }}
                      >
                        {assessResult.mean_rating
                          ? assessResult.mean_rating.toFixed(2)
                          : 'N/A'}
                      </Typography>
                    </Card>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
                      <Typography variant="caption" color="text.secondary">
                        Needs Improvement
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 700, color: '#FF6B6B' }}>
                        {assessResult.needs_improvement_count ?? 0}
                        <Typography
                          component="span"
                          variant="caption"
                          sx={{ ml: 0.5 }}
                        >
                          ({assessResult.needs_improvement_percent?.toFixed(1) ?? 0}%)
                        </Typography>
                      </Typography>
                    </Card>
                  </Grid>
                </Grid>

                {/* Action buttons after completion */}
                <Divider sx={{ mb: 3 }} />
                <Box
                  sx={{
                    display: 'flex',
                    gap: 2,
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                  }}
                >
                  <Button
                    variant="contained"
                    startIcon={<VisibilityIcon />}
                    onClick={() => navigate(`/results/${assessResult.id}`)}
                  >
                    View Detailed Results
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<DownloadIcon />}
                    onClick={() => api.downloadResults(assessResult.id)}
                  >
                    Download .xlsx
                  </Button>
                  <Button
                    variant="outlined"
                    color="secondary"
                    startIcon={<RestartAltIcon />}
                    onClick={handleReset}
                  >
                    New Assessment
                  </Button>
                </Box>
              </Box>
            )}

            {/* Run button (only show when not running/completed) */}
            {assessStatus === null && (
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Button
                  variant="outlined"
                  onClick={() => setActiveStep(1)}
                >
                  Back
                </Button>
                <Button
                  variant="contained"
                  size="large"
                  color="primary"
                  startIcon={<PlayArrowIcon />}
                  onClick={handleRunAssessment}
                >
                  Run Assessment
                </Button>
              </Box>
            )}

            {/* Retry button on error */}
            {assessStatus === 'error' && (
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 2 }}>
                <Button
                  variant="outlined"
                  startIcon={<RestartAltIcon />}
                  onClick={handleReset}
                >
                  Start Over
                </Button>
                <Button
                  variant="contained"
                  startIcon={<PlayArrowIcon />}
                  onClick={handleRunAssessment}
                >
                  Retry Assessment
                </Button>
              </Box>
            )}
          </CardContent>
        </Card>
      )}
    </Box>
  );
}

export default AssessPage;