/**
 * ConfigPage.jsx
 * ==============
 * Configuration management page with two tabs:
 *   Tab 1: Scoring Weights — view and update the 5 scoring weights
 *   Tab 2: Teams — list, add, edit, toggle, delete teams
 *
 * Layout:
 *   ┌────────────────────────────────────────┐
 *   │  Tabs: [ Scoring Weights | Teams ]    │
 *   ├────────────────────────────────────────┤
 *   │                                        │
 *   │  Tab Content                           │
 *   │                                        │
 *   └────────────────────────────────────────┘
 */

import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  Box,
  Card,
  CardContent,
  Grid,
  Typography,
  Button,
  TextField,
  Tabs,
  Tab,
  Chip,
  Switch,
  Skeleton,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Divider,
  LinearProgress,
  FormControlLabel,
  IconButton,
  Tooltip,
} from '@mui/material';

// Icons
import SaveIcon from '@mui/icons-material/Save';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import RefreshIcon from '@mui/icons-material/Refresh';
import SettingsIcon from '@mui/icons-material/Settings';
import GroupsIcon from '@mui/icons-material/Groups';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import InfoIcon from '@mui/icons-material/Info';

import api from '../api/client';

// ---------------------------------------------------------------------------
// Tab Panel component
// ---------------------------------------------------------------------------

/**
 * @brief Tab panel wrapper — shows content only when active.
 * @param {Object} props - { children, value, index }
 * @returns {JSX.Element|null} Panel content or null.
 */
function TabPanel({ children, value, index }) {
  if (value !== index) return null;
  return <Box sx={{ pt: 3 }}>{children}</Box>;
}

// ---------------------------------------------------------------------------
// Default team form values
// ---------------------------------------------------------------------------

const DEFAULT_TEAM_FORM = {
  team_id: '',
  name: '',
  enabled: true,
  input_dir: '',
  output_dir: '',
  input_file: '',
  column_name: '',
  incident_column: '',
  resolved_by_column: '',
  check_reopen_info: false,
};

/**
 * @brief Configuration page component.
 * @returns {JSX.Element} Config page with weights and teams tabs.
 */
function ConfigPage() {
  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Weights state
  const [weights, setWeights] = useState({
    completeness: 0,
    length: 0,
    sentiment: 0,
    keywords: 0,
    grammar: 0,
  });
  const [originalWeights, setOriginalWeights] = useState({});
  const [weightsSaving, setWeightsSaving] = useState(false);

  // Teams state
  const [teams, setTeams] = useState([]);
  const [teamsLoading, setTeamsLoading] = useState(true);

  // Team dialog state (add/edit)
  const [teamDialogOpen, setTeamDialogOpen] = useState(false);
  const [teamDialogMode, setTeamDialogMode] = useState('add'); // 'add' | 'edit'
  const [teamForm, setTeamForm] = useState({ ...DEFAULT_TEAM_FORM });
  const [teamSaving, setTeamSaving] = useState(false);

  // Delete dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // App info
  const [appInfo, setAppInfo] = useState({});

  // -------------------------------------------------------------------------
  // Fetch config on mount
  // -------------------------------------------------------------------------
  useEffect(() => {
    fetchConfig();
    fetchTeams();
  }, []);

  /**
   * @brief Fetch full configuration from API.
   */
  const fetchConfig = async () => {
    setLoading(true);
    setError(null);

    try {
      const data = await api.getConfig();

      // Set weights
      const w = data.scoring_weights || {};
      const weightValues = {
        completeness: w.completeness || 0,
        length: w.length || 0,
        sentiment: w.sentiment || 0,
        keywords: w.keywords || 0,
        grammar: w.grammar || 0,
      };
      setWeights(weightValues);
      setOriginalWeights(weightValues);

      // Set app info
      setAppInfo({
        name: data.app_name,
        version: data.app_version,
        basePath: data.base_folder_path,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * @brief Fetch all teams from API.
   */
  const fetchTeams = async () => {
    setTeamsLoading(true);
    try {
      const data = await api.getTeams();
      setTeams(data || []);
    } catch (err) {
      console.error('Failed to fetch teams:', err);
    } finally {
      setTeamsLoading(false);
    }
  };

  // -------------------------------------------------------------------------
  // Weights handlers
  // -------------------------------------------------------------------------

  /**
   * @brief Handle weight input change.
   * @param {string} field - Weight field name.
   * @param {string} value - Input value string.
   */
  const handleWeightChange = (field, value) => {
    const numValue = parseFloat(value) || 0;
    setWeights((prev) => ({
      ...prev,
      [field]: numValue,
    }));
  };

  /**
   * @brief Calculate total of all weights.
   * @returns {number} Sum of all weights.
   */
  const getWeightTotal = () => {
    return Object.values(weights).reduce((sum, val) => sum + val, 0);
  };

  /**
   * @brief Check if weights have been modified.
   * @returns {boolean} True if weights differ from original.
   */
  const weightsModified = () => {
    return JSON.stringify(weights) !== JSON.stringify(originalWeights);
  };

  /**
   * @brief Save updated weights to backend.
   */
  const handleSaveWeights = async () => {
    const total = getWeightTotal();
    const roundedTotal = Math.round(total * 100) / 100;

    if (roundedTotal !== 1.0) {
      toast.error(`Weights must sum to 1.0. Current total: ${roundedTotal}`);
      return;
    }

    setWeightsSaving(true);
    try {
      await api.updateWeights(weights);
      setOriginalWeights({ ...weights });
      toast.success('Scoring weights updated successfully!');
    } catch (err) {
      toast.error('Failed to save weights: ' + err.message);
    } finally {
      setWeightsSaving(false);
    }
  };

  /**
   * @brief Reset weights to original values.
   */
  const handleResetWeights = () => {
    setWeights({ ...originalWeights });
  };

  // -------------------------------------------------------------------------
  // Team handlers
  // -------------------------------------------------------------------------

  /**
   * @brief Open add team dialog.
   */
  const handleAddTeam = () => {
    setTeamForm({ ...DEFAULT_TEAM_FORM });
    setTeamDialogMode('add');
    setTeamDialogOpen(true);
  };

  /**
   * @brief Open edit team dialog.
   * @param {Object} team - Team object to edit.
   */
  const handleEditTeam = (team) => {
    setTeamForm({
      team_id: team.team_id,
      name: team.name,
      enabled: team.enabled,
      input_dir: team.input_dir,
      output_dir: team.output_dir,
      input_file: team.input_file,
      column_name: team.column_name,
      incident_column: team.incident_column,
      resolved_by_column: team.resolved_by_column,
      check_reopen_info: team.check_reopen_info,
    });
    setTeamDialogMode('edit');
    setTeamDialogOpen(true);
  };

  /**
   * @brief Handle team form field change.
   * @param {string} field - Form field name.
   * @param {any} value - New value.
   */
  const handleTeamFormChange = (field, value) => {
    setTeamForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  /**
   * @brief Save team (add or edit).
   */
  const handleSaveTeam = async () => {
    // Validate required fields
    if (!teamForm.name.trim()) {
      toast.error('Team name is required');
      return;
    }

    if (teamDialogMode === 'add' && !teamForm.team_id.trim()) {
      toast.error('Team ID is required');
      return;
    }

    if (!teamForm.input_file.trim()) {
      toast.error('Input file name is required');
      return;
    }

    if (!teamForm.column_name.trim()) {
      toast.error('Column name is required');
      return;
    }

    setTeamSaving(true);
    try {
      if (teamDialogMode === 'add') {
        const teamConfig = {
          name: teamForm.name,
          enabled: teamForm.enabled,
          input_dir: teamForm.input_dir,
          output_dir: teamForm.output_dir,
          input_file: teamForm.input_file,
          column_name: teamForm.column_name,
          incident_column: teamForm.incident_column,
          resolved_by_column: teamForm.resolved_by_column,
          check_reopen_info: teamForm.check_reopen_info,
        };
        await api.addTeam(teamForm.team_id, teamConfig);
        toast.success(`Team "${teamForm.name}" added successfully!`);
      } else {
        const updates = {
          name: teamForm.name,
          enabled: teamForm.enabled,
          input_dir: teamForm.input_dir,
          output_dir: teamForm.output_dir,
          input_file: teamForm.input_file,
          column_name: teamForm.column_name,
          incident_column: teamForm.incident_column,
          resolved_by_column: teamForm.resolved_by_column,
          check_reopen_info: teamForm.check_reopen_info,
        };
        await api.updateTeam(teamForm.team_id, updates);
        toast.success(`Team "${teamForm.name}" updated successfully!`);
      }

      setTeamDialogOpen(false);
      fetchTeams();
    } catch (err) {
      toast.error(
        `Failed to ${teamDialogMode} team: ${err.message}`
      );
    } finally {
      setTeamSaving(false);
    }
  };

  /**
   * @brief Toggle team enabled/disabled.
   * @param {Object} team - Team to toggle.
   */
  const handleToggleTeam = async (team) => {
    try {
      const result = await api.toggleTeam(team.team_id);
      toast.success(result.message);
      fetchTeams();
    } catch (err) {
      toast.error('Toggle failed: ' + err.message);
    }
  };

  /**
   * @brief Open delete confirmation dialog.
   * @param {Object} team - Team to delete.
   */
  const handleDeleteClick = (team) => {
    setDeleteTarget(team);
    setDeleteDialogOpen(true);
  };

  /**
   * @brief Confirm and execute team deletion.
   */
  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    try {
      await api.deleteTeam(deleteTarget.team_id);
      toast.success(`Team "${deleteTarget.name}" deleted.`);
      setDeleteDialogOpen(false);
      setDeleteTarget(null);
      fetchTeams();
    } catch (err) {
      toast.error('Delete failed: ' + err.message);
    } finally {
      setDeleting(false);
    }
  };

  // Weight total and validation
  const weightTotal = getWeightTotal();
  const roundedTotal = Math.round(weightTotal * 100) / 100;
  const isWeightValid = roundedTotal === 1.0;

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
            Configuration
          </Typography>
          <Typography variant="subtitle1">
            Manage scoring weights and team settings
          </Typography>
        </Box>

        {/* App info */}
        {appInfo.version && (
          <Chip
            icon={<InfoIcon />}
            label={`${appInfo.name} v${appInfo.version}`}
            variant="outlined"
            size="small"
          />
        )}
      </Box>

      {/* ================================================================= */}
      {/* Error Alert                                                       */}
      {/* ================================================================= */}
      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* ================================================================= */}
      {/* Tabs                                                              */}
      {/* ================================================================= */}
      <Card>
        <Tabs
          value={activeTab}
          onChange={(_, newValue) => setActiveTab(newValue)}
          sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}
        >
          <Tab
            icon={<SettingsIcon />}
            iconPosition="start"
            label="Scoring Weights"
          />
          <Tab
            icon={<GroupsIcon />}
            iconPosition="start"
            label={`Teams (${teams.length})`}
          />
        </Tabs>

        {/* =============================================================== */}
        {/* Tab 1: Scoring Weights                                         */}
        {/* =============================================================== */}
        <TabPanel value={activeTab} index={0}>
          <Box sx={{ px: 3, pb: 3 }}>
            {loading ? (
              <Box>
                {[...Array(5)].map((_, i) => (
                  <Skeleton
                    key={i}
                    variant="rounded"
                    height={56}
                    sx={{ mb: 2, borderRadius: 2 }}
                  />
                ))}
              </Box>
            ) : (
              <>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                  Configure the weight of each scoring criteria. All weights must
                  sum to exactly <strong>1.0</strong>.
                </Typography>

                {/* Weight inputs */}
                <Grid container spacing={2.5}>
                  {[
                    {
                      key: 'completeness',
                      label: 'Completeness',
                      description: 'How thorough the resolution notes are',
                      color: '#009999',
                    },
                    {
                      key: 'length',
                      label: 'Length',
                      description: 'Appropriate length of resolution text',
                      color: '#003366',
                    },
                    {
                      key: 'sentiment',
                      label: 'Sentiment',
                      description: 'Professional and positive tone',
                      color: '#FF6B6B',
                    },
                    {
                      key: 'keywords',
                      label: 'Keywords',
                      description: 'Presence of relevant technical keywords',
                      color: '#FFB347',
                    },
                    {
                      key: 'grammar',
                      label: 'Grammar',
                      description: 'Grammatical correctness and clarity',
                      color: '#4CAF50',
                    },
                  ].map((item) => (
                    <Grid size={{ xs: 12, sm: 6, md: 4 }} key={item.key}>
                      <Card
                        variant="outlined"
                        sx={{
                          p: 2.5,
                          borderLeft: `4px solid ${item.color}`,
                        }}
                      >
                        <Typography
                          variant="subtitle2"
                          sx={{ fontWeight: 700, mb: 0.5 }}
                        >
                          {item.label}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block', mb: 1.5 }}
                        >
                          {item.description}
                        </Typography>
                        <TextField
                          type="number"
                          size="small"
                          fullWidth
                          value={weights[item.key]}
                          onChange={(e) =>
                            handleWeightChange(item.key, e.target.value)
                          }
                          inputProps={{
                            min: 0,
                            max: 1,
                            step: 0.05,
                          }}
                        />
                        {/* Visual bar */}
                        <LinearProgress
                          variant="determinate"
                          value={weights[item.key] * 100}
                          sx={{
                            mt: 1,
                            height: 4,
                            borderRadius: 2,
                            backgroundColor: '#E0E3E8',
                            '& .MuiLinearProgress-bar': {
                              backgroundColor: item.color,
                              borderRadius: 2,
                            },
                          }}
                        />
                      </Card>
                    </Grid>
                  ))}

                  {/* Total card */}
                  <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                    <Card
                      variant="outlined"
                      sx={{
                        p: 2.5,
                        borderLeft: `4px solid ${isWeightValid ? '#4CAF50' : '#FF6B6B'}`,
                        backgroundColor: isWeightValid
                          ? 'rgba(76, 175, 80, 0.04)'
                          : 'rgba(255, 107, 107, 0.04)',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        alignItems: 'center',
                      }}
                    >
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                        Total
                      </Typography>
                      <Typography
                        variant="h4"
                        sx={{
                          fontWeight: 800,
                          color: isWeightValid ? '#4CAF50' : '#FF6B6B',
                        }}
                      >
                        {roundedTotal.toFixed(2)}
                      </Typography>
                      <Chip
                        label={isWeightValid ? 'Valid ✓' : 'Must equal 1.0'}
                        size="small"
                        color={isWeightValid ? 'success' : 'error'}
                        variant="outlined"
                        sx={{ mt: 1 }}
                      />
                    </Card>
                  </Grid>
                </Grid>

                {/* Action buttons */}
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    gap: 2,
                    mt: 3,
                  }}
                >
                  <Button
                    variant="outlined"
                    onClick={handleResetWeights}
                    disabled={!weightsModified() || weightsSaving}
                  >
                    Reset
                  </Button>
                  <Button
                    variant="contained"
                    startIcon={<SaveIcon />}
                    onClick={handleSaveWeights}
                    disabled={
                      !isWeightValid || !weightsModified() || weightsSaving
                    }
                  >
                    {weightsSaving ? 'Saving...' : 'Save Weights'}
                  </Button>
                </Box>
              </>
            )}
          </Box>
        </TabPanel>

        {/* =============================================================== */}
        {/* Tab 2: Teams                                                   */}
        {/* =============================================================== */}
        <TabPanel value={activeTab} index={1}>
          <Box sx={{ px: 3, pb: 3 }}>
            {/* Header with Add button */}
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                mb: 3,
              }}
            >
              <Typography variant="body2" color="text.secondary">
                Manage team configurations for quality assessment.
              </Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<RefreshIcon />}
                  onClick={fetchTeams}
                >
                  Refresh
                </Button>
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<AddIcon />}
                  onClick={handleAddTeam}
                >
                  Add Team
                </Button>
              </Box>
            </Box>

            {/* Teams list */}
            {teamsLoading ? (
              <Box>
                {[...Array(3)].map((_, i) => (
                  <Skeleton
                    key={i}
                    variant="rounded"
                    height={120}
                    sx={{ mb: 2, borderRadius: 3 }}
                  />
                ))}
              </Box>
            ) : teams.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 6 }}>
                <GroupsIcon
                  sx={{ fontSize: 64, color: 'text.secondary', opacity: 0.3, mb: 2 }}
                />
                <Typography variant="h6" color="text.secondary" gutterBottom>
                  No Teams Configured
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                  Add your first team to start running assessments.
                </Typography>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={handleAddTeam}
                >
                  Add Team
                </Button>
              </Box>
            ) : (
              <Grid container spacing={2}>
                {teams.map((team) => (
                  <Grid size={{ xs: 12, md: 6 }} key={team.team_id}>
                    <Card
                      variant="outlined"
                      sx={{
                        opacity: team.enabled ? 1 : 0.6,
                        borderLeft: `4px solid ${team.enabled ? '#009999' : '#9E9E9E'}`,
                        transition: 'opacity 0.2s',
                      }}
                    >
                      <CardContent sx={{ py: 2 }}>
                        {/* Team header */}
                        <Box
                          sx={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            mb: 1.5,
                          }}
                        >
                          <Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Typography variant="h6" sx={{ fontSize: '1rem' }}>
                                {team.name}
                              </Typography>
                              <Chip
                                label={team.team_id}
                                size="small"
                                variant="outlined"
                                sx={{ fontSize: '0.7rem' }}
                              />
                              <Chip
                                icon={
                                  team.enabled ? (
                                    <CheckCircleIcon />
                                  ) : (
                                    <CancelIcon />
                                  )
                                }
                                label={team.enabled ? 'Enabled' : 'Disabled'}
                                size="small"
                                color={team.enabled ? 'success' : 'default'}
                                variant="outlined"
                                sx={{ fontSize: '0.7rem' }}
                              />
                            </Box>
                          </Box>

                          {/* Action buttons */}
                          <Box sx={{ display: 'flex', gap: 0.5 }}>
                            <Tooltip title={team.enabled ? 'Disable' : 'Enable'}>
                              <Switch
                                size="small"
                                checked={team.enabled}
                                onChange={() => handleToggleTeam(team)}
                                color="primary"
                              />
                            </Tooltip>
                            <Tooltip title="Edit">
                              <IconButton
                                size="small"
                                onClick={() => handleEditTeam(team)}
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Delete">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => handleDeleteClick(team)}
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </Box>

                        {/* Team details */}
                        <Grid container spacing={1}>
                          <Grid size={{ xs: 6 }}>
                            <Typography variant="caption" color="text.secondary">
                              Input File
                            </Typography>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {team.input_file || '—'}
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 6 }}>
                            <Typography variant="caption" color="text.secondary">
                              Column
                            </Typography>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {team.column_name || '—'}
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 6 }}>
                            <Typography variant="caption" color="text.secondary">
                              Incident Column
                            </Typography>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {team.incident_column || '—'}
                            </Typography>
                          </Grid>
                          <Grid size={{ xs: 6 }}>
                            <Typography variant="caption" color="text.secondary">
                              Re-open Check
                            </Typography>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {team.check_reopen_info ? 'Yes' : 'No'}
                            </Typography>
                          </Grid>
                        </Grid>
                      </CardContent>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            )}
          </Box>
        </TabPanel>
      </Card>

      {/* ================================================================= */}
      {/* Add/Edit Team Dialog                                              */}
      {/* ================================================================= */}
      <Dialog
        open={teamDialogOpen}
        onClose={() => setTeamDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          {teamDialogMode === 'add' ? 'Add New Team' : `Edit Team: ${teamForm.name}`}
        </DialogTitle>
        <DialogContent dividers>
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 2.5,
              pt: 1,
            }}
          >
            {/* Team ID (only for add) */}
            {teamDialogMode === 'add' && (
              <TextField
                label="Team ID"
                value={teamForm.team_id}
                onChange={(e) =>
                  handleTeamFormChange(
                    'team_id',
                    e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '')
                  )
                }
                helperText="Lowercase letters, numbers, underscores only (e.g., 'wind_power')"
                required
                fullWidth
                size="small"
              />
            )}

            {/* Team Name */}
            <TextField
              label="Team Name"
              value={teamForm.name}
              onChange={(e) => handleTeamFormChange('name', e.target.value)}
              helperText="Display name (e.g., 'Wind Power Division')"
              required
              fullWidth
              size="small"
            />

            <Divider />

            {/* File configuration */}
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              File Configuration
            </Typography>

            <Grid container spacing={2}>
              <Grid size={{ xs: 6 }}>
                <TextField
                  label="Input Directory"
                  value={teamForm.input_dir}
                  onChange={(e) =>
                    handleTeamFormChange('input_dir', e.target.value)
                  }
                  helperText="Relative path"
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 6 }}>
                <TextField
                  label="Output Directory"
                  value={teamForm.output_dir}
                  onChange={(e) =>
                    handleTeamFormChange('output_dir', e.target.value)
                  }
                  helperText="Relative path"
                  fullWidth
                  size="small"
                />
              </Grid>
            </Grid>

            <TextField
              label="Input File Name"
              value={teamForm.input_file}
              onChange={(e) =>
                handleTeamFormChange('input_file', e.target.value)
              }
              helperText="Default input file (e.g., 'team_data.xlsx')"
              required
              fullWidth
              size="small"
            />

            <Divider />

            {/* Column configuration */}
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Column Mapping
            </Typography>

            <TextField
              label="Resolution Notes Column"
              value={teamForm.column_name}
              onChange={(e) =>
                handleTeamFormChange('column_name', e.target.value)
              }
              helperText="Column containing resolution text to assess"
              required
              fullWidth
              size="small"
            />

            <Grid container spacing={2}>
              <Grid size={{ xs: 6 }}>
                <TextField
                  label="Incident Number Column"
                  value={teamForm.incident_column}
                  onChange={(e) =>
                    handleTeamFormChange('incident_column', e.target.value)
                  }
                  helperText="Ticket ID column"
                  fullWidth
                  size="small"
                />
              </Grid>
              <Grid size={{ xs: 6 }}>
                <TextField
                  label="Resolved By Column"
                  value={teamForm.resolved_by_column}
                  onChange={(e) =>
                    handleTeamFormChange('resolved_by_column', e.target.value)
                  }
                  helperText="Resolver name column"
                  fullWidth
                  size="small"
                />
              </Grid>
            </Grid>

            <Divider />

            {/* Options */}
            <FormControlLabel
              control={
                <Switch
                  checked={teamForm.check_reopen_info}
                  onChange={(e) =>
                    handleTeamFormChange('check_reopen_info', e.target.checked)
                  }
                  color="primary"
                />
              }
              label="Check re-opening information"
            />

            <FormControlLabel
              control={
                <Switch
                  checked={teamForm.enabled}
                  onChange={(e) =>
                    handleTeamFormChange('enabled', e.target.checked)
                  }
                  color="primary"
                />
              }
              label="Team enabled"
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button
            onClick={() => setTeamDialogOpen(false)}
            disabled={teamSaving}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            startIcon={<SaveIcon />}
            onClick={handleSaveTeam}
            disabled={teamSaving}
          >
            {teamSaving
              ? 'Saving...'
              : teamDialogMode === 'add'
              ? 'Add Team'
              : 'Save Changes'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ================================================================= */}
      {/* Delete Team Confirmation Dialog                                   */}
      {/* ================================================================= */}
      <Dialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
      >
        <DialogTitle>Delete Team</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to delete team{' '}
            <strong>"{deleteTarget?.name}"</strong> ({deleteTarget?.team_id})?
            <br />
            <br />
            This removes the team from configuration. Assessment history and
            files are preserved.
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
            {deleting ? 'Deleting...' : 'Delete Team'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default ConfigPage;