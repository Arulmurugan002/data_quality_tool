/**
 * AssessPage.jsx
 * ==============
 * Upload & Run Assessment page.
 * Four-step workflow:
 *   Step 1: Select team
 *   Step 2: Upload input file (drag & drop)
 *   Step 3: Select assessment type (Quality / Compliance / Both)
 *   Step 4: Run assessment & view progress
 *
 * Layout:
 *   ┌────────────────────────────────────────┐
 *   │  Step Indicator (1 → 2 → 3 → 4)       │
 *   ├────────────────────────────────────────┤
 *   │                                        │
 *   │  Step Content                          │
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
  Radio,
  RadioGroup,
  FormControlLabel,
  TextField,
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
import FactCheckIcon from '@mui/icons-material/FactCheck';
import GradingIcon from '@mui/icons-material/Grading';
import PlaylistAddCheckIcon from '@mui/icons-material/PlaylistAddCheck';

import api from '../api/client';
import { RATING_COLORS } from '../theme';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STEPS = ['Select Team', 'Upload File', 'Assessment Type', 'Run Assessment'];

const ALLOWED_EXTENSIONS = ['.csv', '.xlsx', '.xls'];

/** Assessment type options */
const ASSESSMENT_TYPES = {
  quality: {
    id: 'quality',
    label: 'Quality Check Only',
    description: 'Assess closed tickets — Resolution Notes quality (Grammar, Completeness, Length, Sentiment, Keywords)',
    icon: <GradingIcon sx={{ fontSize: 36 }} />,
    color: '#009999',
  },
  compliance: {
    id: 'compliance',
    label: 'Compliance Check Only',
    description: 'Assess active tickets — Reopen status, Work Notes freshness, Aged ticket check',
    icon: <FactCheckIcon sx={{ fontSize: 36 }} />,
    color: '#E67E22',
  },
  both: {
    id: 'both',
    label: 'Both (Recommended)',
    description: 'Run full assessment — Quality check on closed tickets + Compliance check on active tickets',
    icon: <PlaylistAddCheckIcon sx={{ fontSize: 36 }} />,
    color: '#003366',
  },
};

/**
 * @brief Assess page component with 4-step workflow.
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

  // File's last modified timestamp from user's PC, returned by backend upload API.
  const [fileLastModified, setFileLastModified] = useState(null);

  // Optional manual compliance reference date.
  // Date-only format: YYYY-MM-DD.
  // If blank, backend uses fileLastModified by default.
  const [complianceReferenceDate, setComplianceReferenceDate] = useState('');

  // Assessment type selection
  const [assessmentType, setAssessmentType] = useState('both');

  // Quality assessment state
  const [assessStatus, setAssessStatus] = useState(null); // null | 'running' | 'completed' | 'error'
  const [assessResult, setAssessResult] = useState(null);
  const [assessError, setAssessError] = useState(null);

  // Compliance assessment state
  const [complianceStatus, setComplianceStatus] = useState(null); // null | 'pending' | 'running' | 'completed' | 'error'
  const [complianceResult, setComplianceResult] = useState(null);
  const [complianceError, setComplianceError] = useState(null);

  const [teamsLoading, setTeamsLoading] = useState(true);

  // -------------------------------------------------------------------------
  // Fetch teams on mount
  // -------------------------------------------------------------------------
  useEffect(() => {
    const fetchTeams = async () => {
      try {
        const data = await api.getTeams();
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
      setFileLastModified(null);
      setComplianceReferenceDate('');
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

      // Capture the file's last modified time from upload response.
      // This becomes default compliance reference date if user does not select one.
      setFileLastModified(response.file_last_modified || null);

      setActiveStep(2);
      toast.success(`File "${selectedFile.name}" uploaded successfully!`);
    } catch (err) {
      setUploadStatus('error');
      toast.error('Upload failed: ' + err.message);
    }
  };

  /**
   * @brief Handle assessment type selection and move to step 4.
   */
  const handleTypeSelect = () => {
    setActiveStep(3);
  };

  /**
   * @brief Run the assessment pipeline based on selected type.
   */
  const handleRunAssessment = async () => {
    const runQuality = assessmentType === 'quality' || assessmentType === 'both';
    const runCompliance = assessmentType === 'compliance' || assessmentType === 'both';

    // Reset states
    if (runQuality) {
      setAssessStatus('running');
      setAssessError(null);
    }

    if (runCompliance) {
      setComplianceStatus('pending');
      setComplianceError(null);
    }

    // -----------------------------------------------------------------------
    // Run Quality Assessment
    // -----------------------------------------------------------------------
    if (runQuality) {
      try {
        const result = await api.runAssessment(
          selectedTeam,
          selectedFile?.name || null
        );

        setAssessStatus('completed');
        setAssessResult(result);

        toast.success(
          `Quality assessment completed! ${result.assessed_count} tickets assessed.`
        );
      } catch (err) {
        setAssessStatus('error');
        setAssessError(err.message);

        toast.error('Quality assessment failed: ' + err.message);

        // If running only quality and it fails, stop here.
        // If running both, still attempt compliance.
        if (!runCompliance) return;
      }
    }

    // -----------------------------------------------------------------------
    // Run Compliance Assessment
    // -----------------------------------------------------------------------
    if (runCompliance) {
      setComplianceStatus('running');

      try {
        const result = await api.compliance.runAssessment(
          selectedTeam,
          selectedFile?.name || null,
          null, // workNotesDays — use default from config
          null, // agedDays — use default from config
          fileLastModified, // Default reference date source
          complianceReferenceDate || null // Optional manual date-only override
        );

        setComplianceStatus('completed');
        setComplianceResult(result);

        toast.success(
          `Compliance assessment completed! ${result.active_ticket_count} active tickets assessed.`
        );
      } catch (err) {
        setComplianceStatus('error');
        setComplianceError(err.message);

        toast.error('Compliance assessment failed: ' + err.message);
      }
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
    setAssessmentType('both');
    setFileLastModified(null);
    setComplianceReferenceDate('');
    setAssessStatus(null);
    setAssessResult(null);
    setAssessError(null);
    setComplianceStatus(null);
    setComplianceResult(null);
    setComplianceError(null);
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
   * @brief Format date for display without timezone surprises.
   * @param {string|null} value - ISO datetime/date string.
   * @returns {string} Human readable date.
   */
  const formatDateDisplay = (value) => {
    if (!value) return 'Not available';

    try {
      const dateObj = new Date(value);
      if (Number.isNaN(dateObj.getTime())) return 'Not available';

      return dateObj.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return 'Not available';
    }
  };

  /**
   * @brief Get the rating color for a given rating value.
   * @param {number} rating - Rating value, 1-5.
   * @returns {string} Hex color string.
   */
  const getRatingColor = (rating) => {
    const rounded = Math.round(rating);
    return RATING_COLORS[rounded] || '#999';
  };

  /**
   * @brief Check if any assessment is currently running.
   * @returns {boolean} True if any assessment is in progress.
   */
  const isAnyRunning = () => {
    return (
      assessStatus === 'running' ||
      complianceStatus === 'running' ||
      complianceStatus === 'pending'
    );
  };

  /**
   * @brief Check if all selected assessments are done.
   * @returns {boolean} True if all selected assessments have finished.
   */
  const isAllDone = () => {
    const runQuality = assessmentType === 'quality' || assessmentType === 'both';
    const runCompliance = assessmentType === 'compliance' || assessmentType === 'both';

    const qualityDone =
      !runQuality || assessStatus === 'completed' || assessStatus === 'error';

    const complianceDone =
      !runCompliance ||
      complianceStatus === 'completed' ||
      complianceStatus === 'error';

    return qualityDone && complianceDone;
  };

  // -------------------------------------------------------------------------
  // Derived values
  // -------------------------------------------------------------------------
  const selectedTeamInfo = teams.find((t) => t.team_id === selectedTeam);
  const shouldRunCompliance =
    assessmentType === 'compliance' || assessmentType === 'both';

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
          Upload an input file and run quality &amp; compliance assessment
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
                  setUploadResponse(null);
                  setFileLastModified(null);
                  setComplianceReferenceDate('');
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
      {/* Step 3: Assessment Type Selection                                 */}
      {/* ================================================================= */}
      {activeStep === 2 && (
        <Card>
          <CardContent sx={{ p: 4 }}>
            <Typography variant="h6" gutterBottom>
              Select Assessment Type
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Choose which assessment to run on <strong>{selectedFile?.name}</strong>
            </Typography>

            <RadioGroup
              value={assessmentType}
              onChange={(e) => setAssessmentType(e.target.value)}
            >
              <Grid container spacing={2}>
                {Object.values(ASSESSMENT_TYPES).map((type) => (
                  <Grid size={{ xs: 12, md: 4 }} key={type.id}>
                    <Card
                      variant="outlined"
                      onClick={() => setAssessmentType(type.id)}
                      sx={{
                        cursor: 'pointer',
                        height: '100%',
                        borderWidth: 2,
                        borderColor:
                          assessmentType === type.id
                            ? type.color
                            : 'divider',
                        backgroundColor:
                          assessmentType === type.id
                            ? `${type.color}08`
                            : 'transparent',
                        transition: 'all 0.2s ease',
                        '&:hover': {
                          borderColor: type.color,
                          backgroundColor: `${type.color}05`,
                        },
                      }}
                    >
                      <CardContent
                        sx={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          textAlign: 'center',
                          py: 3,
                        }}
                      >
                        <FormControlLabel
                          value={type.id}
                          control={
                            <Radio
                              sx={{
                                color: type.color,
                                '&.Mui-checked': { color: type.color },
                              }}
                            />
                          }
                          label=""
                          sx={{ m: 0 }}
                        />
                        <Box sx={{ color: type.color, mb: 1 }}>
                          {type.icon}
                        </Box>
                        <Typography
                          variant="subtitle1"
                          sx={{
                            fontWeight: 700,
                            color: assessmentType === type.id ? type.color : 'text.primary',
                            mb: 1,
                          }}
                        >
                          {type.label}
                        </Typography>
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{ fontSize: '0.8rem', lineHeight: 1.4 }}
                        >
                          {type.description}
                        </Typography>

                        {type.id === 'both' && (
                          <Chip
                            label="Recommended"
                            size="small"
                            sx={{
                              mt: 1.5,
                              backgroundColor: type.color,
                              color: 'white',
                              fontWeight: 600,
                              fontSize: '0.7rem',
                            }}
                          />
                        )}
                      </CardContent>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            </RadioGroup>

            {/* Info box based on selection */}
            <Alert
              severity="info"
              sx={{ mt: 3 }}
              icon={
                assessmentType === 'quality' ? (
                  <GradingIcon />
                ) : assessmentType === 'compliance' ? (
                  <FactCheckIcon />
                ) : (
                  <PlaylistAddCheckIcon />
                )
              }
            >
              {assessmentType === 'quality' && (
                <Typography variant="body2">
                  <strong>Quality Check</strong> will assess{' '}
                  <strong>closed tickets only</strong> — scoring Resolution Notes on
                  Grammar, Completeness, Length, Sentiment, and Keywords.
                </Typography>
              )}
              {assessmentType === 'compliance' && (
                <Typography variant="body2">
                  <strong>Compliance Check</strong> will assess{' '}
                  <strong>active tickets only</strong> (In Progress, On Hold, New) —
                  checking Reopen status, Work Notes freshness (
                  <strong>2 working days</strong>), and Aged tickets (
                  <strong>7 working days</strong>). Saturday and Sunday are excluded.
                </Typography>
              )}
              {assessmentType === 'both' && (
                <Typography variant="body2">
                  <strong>Full Assessment</strong> will run both checks:{' '}
                  <strong>Quality</strong> on closed tickets +{' '}
                  <strong>Compliance</strong> on active tickets. Compliance
                  calculations use working days only, excluding weekends.
                </Typography>
              )}
            </Alert>

            {/* Action buttons */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 3 }}>
              <Button
                variant="outlined"
                onClick={() => setActiveStep(1)}
              >
                Back
              </Button>
              <Button
                variant="contained"
                size="large"
                onClick={handleTypeSelect}
              >
                Next — Run Assessment
              </Button>
            </Box>
          </CardContent>
        </Card>
      )}

      {/* ================================================================= */}
      {/* Step 4: Run Assessment                                            */}
      {/* ================================================================= */}
      {activeStep === 3 && (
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
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Typography variant="caption" color="text.secondary">
                      Team
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {selectedTeamInfo?.name}
                    </Typography>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Typography variant="caption" color="text.secondary">
                      File
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {selectedFile?.name}
                    </Typography>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Typography variant="caption" color="text.secondary">
                      Size
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {selectedFile ? formatFileSize(selectedFile.size) : 'N/A'}
                    </Typography>
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <Typography variant="caption" color="text.secondary">
                      Assessment Type
                    </Typography>
                    <Chip
                      label={ASSESSMENT_TYPES[assessmentType]?.label}
                      size="small"
                      sx={{
                        mt: 0.5,
                        backgroundColor: ASSESSMENT_TYPES[assessmentType]?.color,
                        color: 'white',
                        fontWeight: 600,
                        fontSize: '0.7rem',
                      }}
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>

            {/* Compliance reference date selector */}
            {shouldRunCompliance && (
              <Card
                variant="outlined"
                sx={{
                  mb: 3,
                  borderColor: '#E67E22',
                  backgroundColor: 'rgba(230, 126, 34, 0.04)',
                }}
              >
                <CardContent sx={{ py: 2.5 }}>
                  <Grid container spacing={2} alignItems="center">
                    <Grid size={{ xs: 12, md: 4 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#E67E22' }}>
                        Compliance Reference Date
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Used for Work Notes and Aged Ticket working-day calculations.
                      </Typography>
                    </Grid>

                    <Grid size={{ xs: 12, md: 3 }}>
                      <TextField
                        fullWidth
                        size="small"
                        type="date"
                        label="Manual Reference Date"
                        value={complianceReferenceDate}
                        onChange={(e) => setComplianceReferenceDate(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        disabled={isAnyRunning() || isAllDone()}
                      />
                    </Grid>

                    <Grid size={{ xs: 12, md: 5 }}>
                      <Alert severity="info" sx={{ py: 0.5 }}>
                        <Typography variant="body2">
                          Leave blank to use uploaded file modified date:
                          {' '}
                          <strong>{formatDateDisplay(fileLastModified)}</strong>.
                          Manual date, if selected, takes priority.
                        </Typography>
                      </Alert>
                    </Grid>
                  </Grid>
                </CardContent>
              </Card>
            )}

            {/* ============================================================= */}
            {/* Running State                                                */}
            {/* ============================================================= */}
            {isAnyRunning() && (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <CircularProgress size={60} thickness={4} sx={{ mb: 2 }} />
                <Typography variant="h6" gutterBottom>
                  Assessment in Progress...
                </Typography>

                {/* Progress indicators for each track */}
                <Box sx={{ maxWidth: 500, mx: 'auto', mt: 3 }}>
                  {(assessmentType === 'quality' || assessmentType === 'both') && (
                    <Box sx={{ mb: 2 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          <GradingIcon sx={{ fontSize: 16, mr: 0.5, verticalAlign: 'text-bottom' }} />
                          Quality Check
                        </Typography>
                        <Chip
                          label={
                            assessStatus === 'running' ? 'Running...' :
                              assessStatus === 'completed' ? 'Done ✓' :
                                assessStatus === 'error' ? 'Failed ✗' : 'Pending'
                          }
                          size="small"
                          color={
                            assessStatus === 'completed' ? 'success' :
                              assessStatus === 'error' ? 'error' : 'default'
                          }
                          variant={assessStatus === 'running' ? 'outlined' : 'filled'}
                        />
                      </Box>
                      <LinearProgress
                        variant={assessStatus === 'running' ? 'indeterminate' : 'determinate'}
                        value={assessStatus === 'completed' || assessStatus === 'error' ? 100 : 0}
                        color={assessStatus === 'error' ? 'error' : 'primary'}
                        sx={{ borderRadius: 2, height: 6 }}
                      />
                    </Box>
                  )}

                  {(assessmentType === 'compliance' || assessmentType === 'both') && (
                    <Box sx={{ mb: 2 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          <FactCheckIcon sx={{ fontSize: 16, mr: 0.5, verticalAlign: 'text-bottom' }} />
                          Compliance Check
                        </Typography>
                        <Chip
                          label={
                            complianceStatus === 'running' ? 'Running...' :
                              complianceStatus === 'completed' ? 'Done ✓' :
                                complianceStatus === 'error' ? 'Failed ✗' :
                                  complianceStatus === 'pending' ? 'Waiting...' : 'Pending'
                          }
                          size="small"
                          color={
                            complianceStatus === 'completed' ? 'success' :
                              complianceStatus === 'error' ? 'error' : 'default'
                          }
                          variant={complianceStatus === 'running' ? 'outlined' : 'filled'}
                        />
                      </Box>
                      <LinearProgress
                        variant={complianceStatus === 'running' ? 'indeterminate' : 'determinate'}
                        value={complianceStatus === 'completed' || complianceStatus === 'error' ? 100 : 0}
                        color={complianceStatus === 'error' ? 'error' : 'primary'}
                        sx={{ borderRadius: 2, height: 6 }}
                      />
                    </Box>
                  )}
                </Box>
              </Box>
            )}

            {/* ============================================================= */}
            {/* Errors                                                       */}
            {/* ============================================================= */}
            {assessStatus === 'error' && (
              <Alert severity="error" sx={{ mb: 2 }} icon={<ErrorIcon />}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  Quality Assessment Failed
                </Typography>
                <Typography variant="body2">
                  {assessError || 'An unexpected error occurred.'}
                </Typography>
              </Alert>
            )}

            {complianceStatus === 'error' && (
              <Alert severity="error" sx={{ mb: 2 }} icon={<ErrorIcon />}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  Compliance Assessment Failed
                </Typography>
                <Typography variant="body2">
                  {complianceError || 'An unexpected error occurred.'}
                </Typography>
              </Alert>
            )}

            {/* ============================================================= */}
            {/* Completed — Results                                          */}
            {/* ============================================================= */}
            {isAllDone() && (assessStatus === 'completed' || complianceStatus === 'completed') && (
              <Box>
                {/* Success banner */}
                <Alert severity="success" sx={{ mb: 3 }} icon={<CheckCircleIcon />}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                    Assessment Completed Successfully!
                  </Typography>
                  <Typography variant="body2">
                    {assessResult && `Quality: ${assessResult.assessed_count} closed tickets assessed. `}
                    {complianceResult && `Compliance: ${complianceResult.active_ticket_count} active tickets assessed.`}
                  </Typography>
                </Alert>

                {/* ---- Quality Results Summary ---- */}
                {assessStatus === 'completed' && assessResult && (
                  <Box sx={{ mb: 3 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
                      <GradingIcon sx={{ color: '#009999' }} />
                      Quality Check Results
                    </Typography>
                    <Grid container spacing={2}>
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
                  </Box>
                )}

                {/* ---- Compliance Results Summary ---- */}
                {complianceStatus === 'completed' && complianceResult && (
                  <Box sx={{ mb: 3 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
                      <FactCheckIcon sx={{ color: '#E67E22' }} />
                      Compliance Check Results
                    </Typography>
                    <Grid container spacing={2}>
                      <Grid size={{ xs: 6, sm: 3 }}>
                        <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
                          <Typography variant="caption" color="text.secondary">
                            Active Tickets
                          </Typography>
                          <Typography variant="h5" sx={{ fontWeight: 700, color: '#003366' }}>
                            {complianceResult.active_ticket_count}
                          </Typography>
                        </Card>
                      </Grid>
                      <Grid size={{ xs: 6, sm: 3 }}>
                        <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
                          <Typography variant="caption" color="text.secondary">
                            Compliant
                          </Typography>
                          <Typography variant="h5" sx={{ fontWeight: 700, color: '#4CAF50' }}>
                            {complianceResult.compliant_count}
                            <Typography component="span" variant="caption" sx={{ ml: 0.5 }}>
                              (3/3)
                            </Typography>
                          </Typography>
                        </Card>
                      </Grid>
                      <Grid size={{ xs: 6, sm: 3 }}>
                        <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
                          <Typography variant="caption" color="text.secondary">
                            Partial
                          </Typography>
                          <Typography variant="h5" sx={{ fontWeight: 700, color: '#FF9800' }}>
                            {complianceResult.partial_compliant_count}
                            <Typography component="span" variant="caption" sx={{ ml: 0.5 }}>
                              (1-2/3)
                            </Typography>
                          </Typography>
                        </Card>
                      </Grid>
                      <Grid size={{ xs: 6, sm: 3 }}>
                        <Card variant="outlined" sx={{ textAlign: 'center', py: 2 }}>
                          <Typography variant="caption" color="text.secondary">
                            Non-Compliant
                          </Typography>
                          <Typography variant="h5" sx={{ fontWeight: 700, color: '#F44336' }}>
                            {complianceResult.non_compliant_count}
                            <Typography component="span" variant="caption" sx={{ ml: 0.5 }}>
                              (0/3)
                            </Typography>
                          </Typography>
                        </Card>
                      </Grid>
                    </Grid>

                    {/* Per-check breakdown */}
                    <Grid container spacing={2} sx={{ mt: 1 }}>
                      <Grid size={{ xs: 12, sm: 4 }}>
                        <Card variant="outlined" sx={{ py: 1.5, px: 2 }}>
                          <Typography variant="caption" color="text.secondary">
                            Reopen Check
                          </Typography>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Typography variant="body2" sx={{ color: '#4CAF50', fontWeight: 600 }}>
                              ✓ {complianceResult.reopen_pass_count} Pass
                            </Typography>
                            <Typography variant="body2" sx={{ color: '#F44336', fontWeight: 600 }}>
                              ✗ {complianceResult.reopen_fail_count} Fail
                            </Typography>
                          </Box>
                        </Card>
                      </Grid>
                      <Grid size={{ xs: 12, sm: 4 }}>
                        <Card variant="outlined" sx={{ py: 1.5, px: 2 }}>
                          <Typography variant="caption" color="text.secondary">
                            Work Notes (≤{complianceResult.threshold_work_notes_days} working days)
                          </Typography>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Typography variant="body2" sx={{ color: '#4CAF50', fontWeight: 600 }}>
                              ✓ {complianceResult.work_notes_pass_count} Pass
                            </Typography>
                            <Typography variant="body2" sx={{ color: '#F44336', fontWeight: 600 }}>
                              ✗ {complianceResult.work_notes_fail_count} Fail
                            </Typography>
                          </Box>
                        </Card>
                      </Grid>
                      <Grid size={{ xs: 12, sm: 4 }}>
                        <Card variant="outlined" sx={{ py: 1.5, px: 2 }}>
                          <Typography variant="caption" color="text.secondary">
                            Aged Ticket (≤{complianceResult.threshold_aged_days} working days)
                          </Typography>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Typography variant="body2" sx={{ color: '#4CAF50', fontWeight: 600 }}>
                              ✓ {complianceResult.aged_pass_count} Pass
                            </Typography>
                            <Typography variant="body2" sx={{ color: '#F44336', fontWeight: 600 }}>
                              ✗ {complianceResult.aged_fail_count} Fail
                            </Typography>
                          </Box>
                        </Card>
                      </Grid>
                    </Grid>
                  </Box>
                )}

                {/* ---- Action Buttons ---- */}
                <Divider sx={{ mb: 3 }} />
                <Box
                  sx={{
                    display: 'flex',
                    gap: 2,
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                  }}
                >
                  {/* Quality results button */}
                  {assessStatus === 'completed' && assessResult && (
                    <>
                      <Button
                        variant="contained"
                        startIcon={<VisibilityIcon />}
                        onClick={() => navigate(`/results/${assessResult.id}`)}
                      >
                        View Quality Results
                      </Button>
                      <Button
                        variant="outlined"
                        startIcon={<DownloadIcon />}
                        onClick={() => api.downloadResults(assessResult.id)}
                      >
                        Download Quality .xlsx
                      </Button>
                    </>
                  )}

                  {/* Compliance results button */}
                  {complianceStatus === 'completed' && complianceResult && (
                    <>
                      <Button
                        variant="contained"
                        startIcon={<VisibilityIcon />}
                        onClick={() => navigate('/compliance')}
                        sx={{
                          backgroundColor: '#E67E22',
                          '&:hover': { backgroundColor: '#D35400' },
                        }}
                      >
                        View Compliance Dashboard
                      </Button>
                      <Button
                        variant="outlined"
                        startIcon={<DownloadIcon />}
                        onClick={() => api.compliance.downloadReport(complianceResult.id)}
                        sx={{
                          borderColor: '#E67E22',
                          color: '#E67E22',
                          '&:hover': {
                            borderColor: '#D35400',
                            backgroundColor: 'rgba(230, 126, 34, 0.04)',
                          },
                        }}
                      >
                        Download Compliance .xlsx
                      </Button>
                    </>
                  )}

                  {/* New assessment button */}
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

            {/* ============================================================= */}
            {/* Run button                                                   */}
            {/* ============================================================= */}
            {assessStatus === null && complianceStatus === null && (
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Button
                  variant="outlined"
                  onClick={() => setActiveStep(2)}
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
                  Run {ASSESSMENT_TYPES[assessmentType]?.label}
                </Button>
              </Box>
            )}

            {/* Retry button on error */}
            {isAllDone() &&
              (assessStatus === 'error' || complianceStatus === 'error') &&
              !(assessStatus === 'completed' || complianceStatus === 'completed') && (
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
                    onClick={() => {
                      setAssessStatus(null);
                      setAssessResult(null);
                      setAssessError(null);
                      setComplianceStatus(null);
                      setComplianceResult(null);
                      setComplianceError(null);
                      setTimeout(handleRunAssessment, 100);
                    }}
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