/**
 * DashboardPage.jsx
 * =================
 * Client-ready executive dashboard for DQT – Data Quality Tool.
 *
 * First impression objective:
 * - Clean, professional, business-focused UI
 * - Clearly explain what the tool does
 * - Show executive summary first
 * - Highlight quality, compliance, business impact, and action focus
 * - Use softer enterprise colors for client-facing presentation
 */

import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import toast from 'react-hot-toast';

// Icons
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CloudDoneIcon from '@mui/icons-material/CloudDone';
import ConfirmationNumberIcon from '@mui/icons-material/ConfirmationNumber';
import DownloadIcon from '@mui/icons-material/Download';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import InsightsIcon from '@mui/icons-material/Insights';
import PercentIcon from '@mui/icons-material/Percent';
import ReportProblemIcon from '@mui/icons-material/ReportProblem';
import ShieldIcon from '@mui/icons-material/Shield';
import SpeedIcon from '@mui/icons-material/Speed';
import StarIcon from '@mui/icons-material/Star';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import VerifiedIcon from '@mui/icons-material/Verified';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

// Charts
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
  Cell,
} from 'recharts';

import api from '../api/client';
import { RATING_COLORS, CHART_COLORS } from '../theme';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const APP_VERSION = 'DQT v2.0';
const MANUAL_EFFORT = '4–6 hours';
const AUTOMATED_EFFORT = '10–15 minutes';

const UI_COLORS = {
  teal: '#008C8C',
  tealDark: '#007575',
  tealLight: '#E6F7F7',
  blue: '#075985',
  blueLight: '#E8F4FA',
  green: '#43A047',
  greenDark: '#2E7D32',
  greenLight: '#E8F5E9',
  amber: '#F9A825',
  amberDark: '#C77700',
  amberLight: '#FFF7E0',
  red: '#EF5350',
  redDark: '#C62828',
  redLight: '#FDECEC',
  slate: '#64748B',
  slateDark: '#334155',
  slateLight: '#F8FAFC',
  border: '#E2E8F0',
};

// ---------------------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------------------

const formatNumber = (value) => {
  if (value === null || value === undefined || value === '') return '0';

  const numericValue = Number(value);

  if (Number.isNaN(numericValue)) return String(value);

  return numericValue.toLocaleString();
};

const formatPercent = (value, digits = 1) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '0.0%';
  }

  return `${Number(value).toFixed(digits)}%`;
};

const formatRating = (value) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return 'N/A';
  }

  return Number(value).toFixed(2);
};

const getDominantRatingLabel = (distribution = []) => {
  if (!Array.isArray(distribution) || distribution.length === 0) return null;

  const sorted = [...distribution].sort(
    (a, b) => Number(b.count || 0) - Number(a.count || 0)
  );

  return sorted[0]?.label || null;
};

const getLowestCriterion = (criteriaAverages = []) => {
  if (!Array.isArray(criteriaAverages) || criteriaAverages.length === 0) {
    return null;
  }

  const sorted = [...criteriaAverages].sort(
    (a, b) => Number(a.average_score || 0) - Number(b.average_score || 0)
  );

  return sorted[0] || null;
};

const buildExecutiveSummary = (dashboard, complianceDashboard) => {
  if (!dashboard) {
    return 'Run an assessment to generate ServiceNow ticket quality and compliance insights.';
  }

  const assessed = dashboard.assessed_tickets ?? 0;
  const meanRating = dashboard.mean_rating;
  const reviewCount = dashboard.needs_improvement_count ?? 0;
  const nonCompliant =
    complianceDashboard?.assessment?.non_compliant_count ?? null;

  if (!assessed || meanRating === null || meanRating === undefined) {
    return 'Quality and compliance insights will appear here after a completed assessment.';
  }

  const complianceText =
    nonCompliant !== null
      ? ` Active ticket compliance identified ${formatNumber(
          nonCompliant
        )} non-compliant incident${
          Number(nonCompliant) === 1 ? '' : 's'
        } requiring follow-up.`
      : '';

  return `DQT assessed ${formatNumber(
    assessed
  )} closed tickets with an average quality rating of ${formatRating(
    meanRating
  )}/5. ${formatNumber(
    reviewCount
  )} tickets require documentation review.${complianceText}`;
};

const buildActionFocus = (dashboard, complianceDashboard) => {
  const actions = [];

  if (!dashboard) {
    return ['Run an assessment to identify ticket quality and compliance focus areas.'];
  }

  const reviewCount = dashboard.needs_improvement_count ?? 0;
  const lowestCriterion = getLowestCriterion(dashboard.criteria_averages || []);
  const complianceAssessment = complianceDashboard?.assessment || null;
  const nonCompliant = complianceAssessment?.non_compliant_count ?? 0;
  const agedCount = complianceDashboard?.total_aged_count ?? 0;
  const workNotesIssues =
    complianceDashboard?.total_work_notes_issues_count ?? 0;

  if (reviewCount > 0) {
    actions.push(
      `Review ${formatNumber(
        reviewCount
      )} tickets requiring documentation improvement.`
    );
  }

  if (nonCompliant > 0) {
    actions.push(
      `Follow up on ${formatNumber(
        nonCompliant
      )} non-compliant active incident${nonCompliant === 1 ? '' : 's'}.`
    );
  }

  if (agedCount > 0) {
    actions.push(
      `Prioritize ${formatNumber(
        agedCount
      )} aged active tickets for operational review.`
    );
  }

  if (workNotesIssues > 0) {
    actions.push(
      `Address ${formatNumber(
        workNotesIssues
      )} active tickets with stale or missing work notes.`
    );
  }

  if (lowestCriterion) {
    actions.push(
      `Improve ${lowestCriterion.criteria} scoring by refining documentation standards and domain keywords.`
    );
  }

  return actions.length > 0
    ? actions
    : ['No immediate action focus identified from the latest assessment.'];
};

const buildKeyInsights = (dashboard, complianceDashboard, coveragePercent) => {
  const insights = [];

  if (!dashboard) {
    return ['No completed assessment data is available yet.'];
  }

  const dominantRating = getDominantRatingLabel(
    dashboard.rating_distribution || []
  );

  if (dominantRating) {
    insights.push(
      `Most assessed closed tickets are currently rated as ${dominantRating}.`
    );
  }

  if ((dashboard.needs_improvement_count ?? 0) > 0) {
    insights.push(
      `${formatNumber(
        dashboard.needs_improvement_count
      )} tickets require documentation review.`
    );
  }

  const lowestCriterion = getLowestCriterion(dashboard.criteria_averages || []);

  if (lowestCriterion) {
    insights.push(
      `${lowestCriterion.criteria} is the lowest scoring quality criterion and should be prioritized.`
    );
  }

  if (coveragePercent > 0) {
    insights.push(
      `Assessment coverage is ${formatPercent(
        coveragePercent
      )} based on assessed tickets versus total tickets.`
    );
  }

  const complianceAssessment = complianceDashboard?.assessment;

  if (complianceAssessment) {
    const nonCompliant = complianceAssessment.non_compliant_count ?? 0;
    const partial = complianceAssessment.partial_compliant_count ?? 0;

    insights.push(
      `Active ticket compliance shows ${formatNumber(
        nonCompliant
      )} non-compliant and ${formatNumber(
        partial
      )} partially compliant tickets.`
    );
  }

  return insights.length > 0
    ? insights
    : ['Assessment data is available, with no major quality or compliance risk detected.'];
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function DashboardPage() {
  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState('all');
  const [dashboard, setDashboard] = useState(null);
  const [complianceDashboard, setComplianceDashboard] = useState(null);
  const [trendData, setTrendData] = useState([]);

  const [loading, setLoading] = useState(true);
  const [complianceLoading, setComplianceLoading] = useState(true);
  const [error, setError] = useState(null);
  const [complianceError, setComplianceError] = useState(null);

  const [downloadingQuality, setDownloadingQuality] = useState(false);
  const [downloadingCompliance, setDownloadingCompliance] = useState(false);

  const totalTickets = dashboard?.total_tickets ?? 0;
  const assessedTickets = dashboard?.assessed_tickets ?? 0;
  const coveragePercent =
    totalTickets > 0 ? (assessedTickets / totalTickets) * 100 : 0;

  const latestQualityAssessment = dashboard?.latest_assessment || null;
  const latestComplianceAssessment = complianceDashboard?.assessment || null;

  const executiveSummary = buildExecutiveSummary(
    dashboard,
    complianceDashboard
  );

  const actionFocus = buildActionFocus(dashboard, complianceDashboard);

  const keyInsights = buildKeyInsights(
    dashboard,
    complianceDashboard,
    coveragePercent
  );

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

  useEffect(() => {
    const fetchDashboard = async () => {
      const teamId = selectedTeam === 'all' ? null : selectedTeam;

      setLoading(true);
      setComplianceLoading(true);
      setError(null);
      setComplianceError(null);

      try {
        const [dashboardData, trends] = await Promise.all([
          teamId ? api.getTeamDashboard(teamId) : api.getDashboard(),
          api.getTrends(teamId, 20),
        ]);

        setDashboard(dashboardData);
        setTrendData(trends || []);
      } catch (err) {
        setError(err.message);
        setDashboard(null);
        setTrendData([]);
      } finally {
        setLoading(false);
      }

      try {
        const complianceData = await api.compliance.getDashboard(teamId);
        setComplianceDashboard(complianceData);
      } catch (err) {
        console.error('Failed to fetch compliance dashboard:', err);
        setComplianceError(err.message);
        setComplianceDashboard(null);
      } finally {
        setComplianceLoading(false);
      }
    };

    fetchDashboard();
  }, [selectedTeam]);

  const handleDownloadQualityReport = async () => {
    if (!latestQualityAssessment?.id) {
      toast.error('No quality report is available to download.');
      return;
    }

    setDownloadingQuality(true);

    try {
      await api.downloadResults(latestQualityAssessment.id);
      toast.success('Quality report download started.');
    } catch (err) {
      toast.error(err.message || 'Failed to download quality report.');
    } finally {
      setDownloadingQuality(false);
    }
  };

  const handleDownloadComplianceReport = async () => {
    if (!latestComplianceAssessment?.id) {
      toast.error('No compliance report is available to download.');
      return;
    }

    setDownloadingCompliance(true);

    try {
      await api.compliance.downloadReport(latestComplianceAssessment.id);
      toast.success('Compliance report download started.');
    } catch (err) {
      toast.error(err.message || 'Failed to download compliance report.');
    } finally {
      setDownloadingCompliance(false);
    }
  };

  const statusChips = [
    {
      label: 'ServiceNow Export',
      icon: <CloudDoneIcon />,
      backgroundColor: UI_COLORS.tealLight,
      color: UI_COLORS.tealDark,
      borderColor: '#A7DCDC',
    },
    {
      label: latestQualityAssessment
        ? 'Quality Assessment Completed'
        : 'Quality Assessment Pending',
      icon: latestQualityAssessment ? <VerifiedIcon /> : <WarningAmberIcon />,
      backgroundColor: latestQualityAssessment
        ? UI_COLORS.greenLight
        : UI_COLORS.amberLight,
      color: latestQualityAssessment ? UI_COLORS.greenDark : UI_COLORS.amberDark,
      borderColor: latestQualityAssessment ? '#A5D6A7' : '#FFE082',
    },
    {
      label: latestComplianceAssessment
        ? 'Compliance Assessment Completed'
        : 'Compliance Assessment Pending',
      icon: latestComplianceAssessment ? <FactCheckIcon /> : <WarningAmberIcon />,
      backgroundColor: latestComplianceAssessment
        ? UI_COLORS.greenLight
        : UI_COLORS.amberLight,
      color: latestComplianceAssessment
        ? UI_COLORS.greenDark
        : UI_COLORS.amberDark,
      borderColor: latestComplianceAssessment ? '#A5D6A7' : '#FFE082',
    },
    {
      label: APP_VERSION,
      icon: <AutoAwesomeIcon />,
      backgroundColor: UI_COLORS.slateLight,
      color: UI_COLORS.slateDark,
      borderColor: UI_COLORS.border,
    },
  ];

  const summaryCards = [
    {
      title: 'Total Tickets',
      value: formatNumber(totalTickets),
      icon: <ConfirmationNumberIcon sx={{ fontSize: 30 }} />,
      color: UI_COLORS.blue,
      bgColor: UI_COLORS.blueLight,
      helper: 'ServiceNow records processed',
    },
    {
      title: 'Closed Tickets Assessed',
      value: formatNumber(assessedTickets),
      icon: <CheckCircleIcon sx={{ fontSize: 30 }} />,
      color: UI_COLORS.teal,
      bgColor: UI_COLORS.tealLight,
      helper: 'Resolution notes evaluated',
    },
    {
      title: 'Assessment Coverage',
      value: formatPercent(coveragePercent),
      icon: <PercentIcon sx={{ fontSize: 30 }} />,
      color: UI_COLORS.green,
      bgColor: UI_COLORS.greenLight,
      helper: 'Assessed vs total tickets',
    },
    {
      title: 'Mean Quality Rating',
      value: formatRating(dashboard?.mean_rating),
      icon: <StarIcon sx={{ fontSize: 30 }} />,
      color: UI_COLORS.amber,
      bgColor: UI_COLORS.amberLight,
      suffix: dashboard?.mean_rating ? '/ 5.0' : '',
      helper: 'Overall documentation score',
    },
    {
      title: 'Tickets Requiring Review',
      value: formatNumber(dashboard?.needs_improvement_count ?? 0),
      icon: <WarningAmberIcon sx={{ fontSize: 30 }} />,
      color: UI_COLORS.red,
      bgColor: UI_COLORS.redLight,
      suffix:
        dashboard?.needs_improvement_percent !== undefined
          ? `(${formatPercent(dashboard.needs_improvement_percent)})`
          : '',
      helper: 'Documentation attention needed',
    },
  ];

  const complianceCards = [
    {
      title: 'Active Tickets',
      value: formatNumber(latestComplianceAssessment?.active_ticket_count ?? 0),
      color: UI_COLORS.blue,
      bgColor: UI_COLORS.blueLight,
    },
    {
      title: 'Compliance Score',
      value:
        latestComplianceAssessment?.mean_compliance_score !== null &&
        latestComplianceAssessment?.mean_compliance_score !== undefined
          ? Number(latestComplianceAssessment.mean_compliance_score).toFixed(1)
          : 'N/A',
      suffix:
        latestComplianceAssessment?.mean_compliance_score !== null &&
        latestComplianceAssessment?.mean_compliance_score !== undefined
          ? '/ 3'
          : '',
      color: UI_COLORS.amber,
      bgColor: UI_COLORS.amberLight,
    },
    {
      title: 'Compliant',
      value: formatNumber(latestComplianceAssessment?.compliant_count ?? 0),
      color: UI_COLORS.green,
      bgColor: UI_COLORS.greenLight,
    },
    {
      title: 'Partial',
      value: formatNumber(
        latestComplianceAssessment?.partial_compliant_count ?? 0
      ),
      color: '#F59E0B',
      bgColor: '#FFF3E0',
    },
    {
      title: 'Non-Compliant',
      value: formatNumber(latestComplianceAssessment?.non_compliant_count ?? 0),
      color: UI_COLORS.red,
      bgColor: UI_COLORS.redLight,
    },
    {
      title: 'Aged Tickets',
      value: formatNumber(complianceDashboard?.total_aged_count ?? 0),
      color: UI_COLORS.red,
      bgColor: UI_COLORS.redLight,
    },
    {
      title: 'Work Notes Issues',
      value: formatNumber(
        complianceDashboard?.total_work_notes_issues_count ?? 0
      ),
      color: UI_COLORS.teal,
      bgColor: UI_COLORS.tealLight,
    },
  ];

  const businessImpactItems = [
    {
      title: 'Effort Reduction',
      description: `Manual review reduced from ${MANUAL_EFFORT} to approximately ${AUTOMATED_EFFORT}.`,
      icon: <SpeedIcon />,
    },
    {
      title: 'Consistent Scoring',
      description: 'Same scoring rules applied across every assessed ticket.',
      icon: <VerifiedIcon />,
    },
    {
      title: 'Faster Governance',
      description:
        'Quick visibility into quality gaps, aged tickets, stale work notes, and compliance risks.',
      icon: <ShieldIcon />,
    },
  ];

  return (
    <Box>
      {/* Header */}
      <Box
        sx={{
          mb: 2,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 2,
          flexWrap: 'wrap',
        }}
      >
        <Box sx={{ maxWidth: 820 }}>
          <Typography variant="h4" sx={{ mb: 0.4 }}>
            Dashboard
          </Typography>

          <Typography
            variant="h6"
            sx={{
              color: 'secondary.main',
              fontWeight: 700,
              mb: 0.4,
              fontSize: { xs: '1rem', md: '1.08rem' },
            }}
          >
            ServiceNow Ticket Quality & Compliance Intelligence
          </Typography>

          <Typography
            variant="body2"
            sx={{
              color: 'text.secondary',
              maxWidth: 780,
            }}
          >
            Automated assessment of closed ticket documentation quality and
            active ticket operational compliance.
          </Typography>

          <Stack
            direction="row"
            spacing={0.75}
            useFlexGap
            flexWrap="wrap"
            sx={{ mt: 1.25 }}
          >
            {statusChips.map((chip) => (
              <Chip
                key={chip.label}
                icon={chip.icon}
                label={chip.label}
                size="small"
                variant="outlined"
                sx={{
                  fontWeight: 800,
                  fontSize: '0.68rem',
                  height: 26,
                  backgroundColor: chip.backgroundColor,
                  color: chip.color,
                  borderColor: chip.borderColor,
                  '& .MuiChip-icon': {
                    color: chip.color,
                    fontSize: '0.95rem',
                  },
                }}
              />
            ))}
          </Stack>
        </Box>

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1}
          alignItems={{ xs: 'stretch', sm: 'center' }}
          sx={{ mt: { xs: 0, md: 0.5 } }}
        >
          <FormControl size="small" sx={{ minWidth: 190 }}>
            <InputLabel>Team</InputLabel>
            <Select
              value={selectedTeam}
              label="Team"
              onChange={(event) => setSelectedTeam(event.target.value)}
            >
              <MenuItem value="all">All Teams</MenuItem>
              {teams.map((team) => (
                <MenuItem key={team.team_id} value={team.team_id}>
                  {team.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Button
            size="small"
            variant="outlined"
            color="primary"
            startIcon={<DownloadIcon />}
            onClick={handleDownloadQualityReport}
            disabled={
              loading || !latestQualityAssessment?.id || downloadingQuality
            }
            sx={{ fontWeight: 700 }}
          >
            {downloadingQuality ? 'Downloading...' : 'Quality Report'}
          </Button>

          <Button
            size="small"
            variant="contained"
            color="primary"
            startIcon={<DownloadIcon />}
            onClick={handleDownloadComplianceReport}
            disabled={
              complianceLoading ||
              !latestComplianceAssessment?.id ||
              downloadingCompliance
            }
            sx={{ fontWeight: 700 }}
          >
            {downloadingCompliance ? 'Downloading...' : 'Compliance Report'}
          </Button>
        </Stack>
      </Box>

      {/* Error Alerts */}
      {error && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {error === 'Cannot connect to server. Is the backend running?'
            ? error
            : 'No quality assessment data available yet. Run an assessment to see dashboard statistics.'}
        </Alert>
      )}

      {complianceError && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Compliance dashboard data is not available yet. Run a compliance
          assessment to see active ticket insights.
        </Alert>
      )}

      {/* Executive Summary */}
      {loading ? (
        <Skeleton variant="rounded" height={82} sx={{ borderRadius: 3, mb: 2 }} />
      ) : (
        <Card
          sx={{
            mb: 2,
            border: '1px solid #B7E4E4',
            background:
              'linear-gradient(135deg, rgba(230,247,247,0.95) 0%, #FFFFFF 100%)',
          }}
        >
          <CardContent sx={{ py: 1.75 }}>
            <Stack direction="row" spacing={1.25} alignItems="flex-start">
              <InsightsIcon sx={{ color: UI_COLORS.teal, mt: 0.2 }} />

              <Box>
                <Typography
                  variant="subtitle2"
                  sx={{
                    fontWeight: 900,
                    color: UI_COLORS.blue,
                    mb: 0.35,
                  }}
                >
                  Executive Summary
                </Typography>

                <Typography
                  variant="body2"
                  sx={{
                    color: 'text.secondary',
                    lineHeight: 1.55,
                  }}
                >
                  {executiveSummary}
                </Typography>
              </Box>
            </Stack>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            sm: 'repeat(2, minmax(0, 1fr))',
            md: 'repeat(3, minmax(0, 1fr))',
            xl: 'repeat(5, minmax(0, 1fr))',
          },
          gap: 2,
          mb: 2,
        }}
      >
        {summaryCards.map((card, index) =>
          loading ? (
            <Skeleton
              key={index}
              variant="rounded"
              height={116}
              sx={{ borderRadius: 3 }}
            />
          ) : (
            <Card
              key={card.title}
              sx={{
                height: '100%',
                border: 'none',
                background: `linear-gradient(135deg, ${card.bgColor} 0%, white 100%)`,
              }}
            >
              <CardContent sx={{ p: 2 }}>
                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 1,
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography
                      variant="subtitle2"
                      sx={{
                        color: 'text.secondary',
                        mb: 0.45,
                        fontSize: '0.68rem',
                        textTransform: 'uppercase',
                        letterSpacing: '0.45px',
                        fontWeight: 800,
                      }}
                    >
                      {card.title}
                    </Typography>

                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: 0.75,
                        flexWrap: 'wrap',
                      }}
                    >
                      <Typography
                        variant="h4"
                        sx={{
                          fontWeight: 900,
                          color: card.color,
                          fontSize: '1.65rem',
                          lineHeight: 1.1,
                        }}
                      >
                        {card.value}
                      </Typography>

                      {card.suffix && (
                        <Typography
                          variant="caption"
                          sx={{
                            color: 'text.secondary',
                            fontWeight: 700,
                          }}
                        >
                          {card.suffix}
                        </Typography>
                      )}
                    </Box>

                    <Typography
                      variant="caption"
                      sx={{
                        color: 'text.secondary',
                        display: 'block',
                        mt: 0.6,
                        fontSize: '0.68rem',
                      }}
                    >
                      {card.helper}
                    </Typography>
                  </Box>

                  <Box
                    sx={{
                      color: card.color,
                      opacity: 0.72,
                      flexShrink: 0,
                    }}
                  >
                    {card.icon}
                  </Box>
                </Box>
              </CardContent>
            </Card>
          )
        )}
      </Box>

      {/* Active Ticket Compliance */}
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ p: 2 }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 2,
              flexWrap: 'wrap',
              mb: 1.5,
            }}
          >
            <Box>
              <Stack direction="row" spacing={1} alignItems="center">
                <ShieldIcon sx={{ color: UI_COLORS.teal }} />
                <Typography variant="h6" sx={{ fontWeight: 800 }}>
                  Active Ticket Compliance
                </Typography>
              </Stack>

              <Typography variant="subtitle2" sx={{ mt: 0.25 }}>
                Operational compliance view for active ServiceNow incidents
              </Typography>
            </Box>

            {latestComplianceAssessment && (
              <Chip
                icon={<FactCheckIcon />}
                label={`Assessment #${latestComplianceAssessment.id}`}
                size="small"
                variant="outlined"
                sx={{
                  fontWeight: 800,
                  backgroundColor: UI_COLORS.tealLight,
                  color: UI_COLORS.tealDark,
                  borderColor: '#A7DCDC',
                  '& .MuiChip-icon': {
                    color: UI_COLORS.tealDark,
                  },
                }}
              />
            )}
          </Box>

          {complianceLoading ? (
            <Skeleton variant="rounded" height={88} sx={{ borderRadius: 3 }} />
          ) : latestComplianceAssessment ? (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: 'repeat(1, minmax(0, 1fr))',
                  sm: 'repeat(2, minmax(0, 1fr))',
                  md: 'repeat(4, minmax(0, 1fr))',
                  xl: 'repeat(7, minmax(0, 1fr))',
                },
                gap: 1.25,
              }}
            >
              {complianceCards.map((item) => (
                <Box
                  key={item.title}
                  sx={{
                    p: 1.4,
                    borderRadius: 2,
                    backgroundColor: item.bgColor,
                    border: '1px solid rgba(15, 23, 42, 0.06)',
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{
                      color: 'text.secondary',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.35px',
                      fontSize: '0.65rem',
                    }}
                  >
                    {item.title}
                  </Typography>

                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: 0.5,
                      mt: 0.35,
                    }}
                  >
                    <Typography
                      variant="h6"
                      sx={{
                        color: item.color,
                        fontWeight: 900,
                        lineHeight: 1.1,
                      }}
                    >
                      {item.value}
                    </Typography>

                    {item.suffix && (
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ fontWeight: 700 }}
                      >
                        {item.suffix}
                      </Typography>
                    )}
                  </Box>
                </Box>
              ))}
            </Box>
          ) : (
            <Alert severity="info">
              No compliance assessment data is available yet. Run a compliance
              assessment to populate this section.
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Business Impact + Action Focus */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent sx={{ p: 2 }}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                <AutoAwesomeIcon sx={{ color: UI_COLORS.teal }} />
                <Box>
                  <Typography variant="h6" sx={{ fontWeight: 800 }}>
                    Business Impact
                  </Typography>
                  <Typography variant="subtitle2">
                    How DQT supports delivery governance
                  </Typography>
                </Box>
              </Stack>

              <Stack spacing={1.2}>
                {businessImpactItems.map((item) => (
                  <Stack
                    key={item.title}
                    direction="row"
                    spacing={1}
                    alignItems="flex-start"
                  >
                    <Box
                      sx={{
                        color: UI_COLORS.teal,
                        mt: 0.15,
                        display: 'flex',
                      }}
                    >
                      {item.icon}
                    </Box>

                    <Box>
                      <Typography
                        variant="body2"
                        sx={{ fontWeight: 800, color: 'text.primary' }}
                      >
                        {item.title}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {item.description}
                      </Typography>
                    </Box>
                  </Stack>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <Card sx={{ height: '100%' }}>
            <CardContent sx={{ p: 2 }}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                <ReportProblemIcon sx={{ color: UI_COLORS.amber }} />
                <Box>
                  <Typography variant="h6" sx={{ fontWeight: 800 }}>
                    Action Focus
                  </Typography>
                  <Typography variant="subtitle2">
                    Recommended follow-up areas from latest assessment
                  </Typography>
                </Box>
              </Stack>

              {loading || complianceLoading ? (
                <Skeleton
                  variant="rounded"
                  height={120}
                  sx={{ borderRadius: 3 }}
                />
              ) : (
                <Stack spacing={1}>
                  {actionFocus.slice(0, 5).map((action, index) => (
                    <Box
                      key={index}
                      sx={{
                        display: 'flex',
                        gap: 1,
                        alignItems: 'flex-start',
                      }}
                    >
                      <Box
                        sx={{
                          mt: 0.45,
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          backgroundColor: UI_COLORS.teal,
                          flexShrink: 0,
                        }}
                      />
                      <Typography variant="body2" color="text.secondary">
                        {action}
                      </Typography>
                    </Box>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Charts Row */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, md: 7 }}>
          {loading ? (
            <Skeleton
              variant="rounded"
              height={340}
              sx={{ borderRadius: 3 }}
            />
          ) : (
            <Card sx={{ height: '100%' }}>
              <CardContent sx={{ p: 2 }}>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>
                  Rating Distribution
                </Typography>
                <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
                  Number of closed tickets per quality rating
                </Typography>

                {dashboard?.rating_distribution?.length > 0 ? (
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart
                      data={dashboard.rating_distribution}
                      margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12 }}
                        axisLine={{ stroke: '#E2E8F0' }}
                      />
                      <YAxis
                        tick={{ fontSize: 12 }}
                        axisLine={{ stroke: '#E2E8F0' }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 8,
                          border: '1px solid #E2E8F0',
                          fontSize: '0.8rem',
                        }}
                        formatter={(value) => [formatNumber(value), 'Tickets']}
                      />
                      <Bar
                        dataKey="count"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={60}
                      >
                        {dashboard.rating_distribution.map((entry, index) => (
                          <Cell
                            key={`rating-cell-${index}`}
                            fill={RATING_COLORS[entry.rating] || '#94A3B8'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Box
                    sx={{
                      height: 250,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Typography variant="body2" color="text.secondary">
                      No rating data available
                    </Typography>
                  </Box>
                )}
              </CardContent>
            </Card>
          )}
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          {loading ? (
            <Skeleton
              variant="rounded"
              height={340}
              sx={{ borderRadius: 3 }}
            />
          ) : (
            <Card sx={{ height: '100%' }}>
              <CardContent sx={{ p: 2 }}>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>
                  Criteria Averages
                </Typography>
                <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
                  Average score per assessment criterion
                </Typography>

                {dashboard?.criteria_averages?.length > 0 ? (
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart
                      data={dashboard.criteria_averages}
                      layout="vertical"
                      margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        type="number"
                        domain={[0, 1]}
                        tick={{ fontSize: 12 }}
                        axisLine={{ stroke: '#E2E8F0' }}
                      />
                      <YAxis
                        type="category"
                        dataKey="criteria"
                        tick={{ fontSize: 12 }}
                        width={90}
                        axisLine={{ stroke: '#E2E8F0' }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 8,
                          border: '1px solid #E2E8F0',
                          fontSize: '0.8rem',
                        }}
                        formatter={(value) => [
                          Number(value).toFixed(3),
                          'Avg Score',
                        ]}
                      />
                      <Bar
                        dataKey="average_score"
                        radius={[0, 6, 6, 0]}
                        maxBarSize={30}
                      >
                        {dashboard.criteria_averages.map((entry, index) => (
                          <Cell
                            key={`criteria-cell-${index}`}
                            fill={CHART_COLORS[index % CHART_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Box
                    sx={{
                      height: 250,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Typography variant="body2" color="text.secondary">
                      No criteria data available
                    </Typography>
                  </Box>
                )}
              </CardContent>
            </Card>
          )}
        </Grid>
      </Grid>

      {/* Key Insights */}
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ p: 2 }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
            <AssignmentTurnedInIcon sx={{ color: UI_COLORS.teal }} />
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 800 }}>
                Key Insights
              </Typography>
              <Typography variant="subtitle2">
                Action-oriented observations
              </Typography>
            </Box>
          </Stack>

          {loading || complianceLoading ? (
            <Skeleton variant="rounded" height={110} sx={{ borderRadius: 3 }} />
          ) : (
            <Grid container spacing={1.25}>
              {keyInsights.map((insight, index) => (
                <Grid size={{ xs: 12, md: 6 }} key={index}>
                  <Box
                    sx={{
                      p: 1.35,
                      borderRadius: 2,
                      backgroundColor: UI_COLORS.slateLight,
                      border: `1px solid ${UI_COLORS.border}`,
                      height: '100%',
                    }}
                  >
                    <Typography variant="body2" color="text.secondary">
                      {insight}
                    </Typography>
                  </Box>
                </Grid>
              ))}
            </Grid>
          )}
        </CardContent>
      </Card>

      {/* Quality Trend */}
      {loading ? (
        <Skeleton variant="rounded" height={330} sx={{ borderRadius: 3 }} />
      ) : (
        <Card>
          <CardContent sx={{ p: 2 }}>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                mb: 1.5,
                flexWrap: 'wrap',
                gap: 1,
              }}
            >
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>
                  Quality Trend
                </Typography>
                <Typography variant="subtitle2">
                  Mean quality rating and review percentage over time
                </Typography>
              </Box>

              <Chip
                icon={<TrendingUpIcon />}
                label={`${trendData.length} assessments`}
                size="small"
                variant="outlined"
                sx={{
                  fontWeight: 800,
                  backgroundColor: UI_COLORS.tealLight,
                  color: UI_COLORS.tealDark,
                  borderColor: '#A7DCDC',
                  '& .MuiChip-icon': {
                    color: UI_COLORS.tealDark,
                  },
                }}
              />
            </Box>

            {trendData.length > 1 ? (
              <ResponsiveContainer width="100%" height={260}>
                <LineChart
                  data={trendData}
                  margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="created_at"
                    tick={{ fontSize: 11 }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickFormatter={(value) => {
                      const date = new Date(value);
                      return date.toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      });
                    }}
                  />
                  <YAxis
                    domain={[0, 5]}
                    tick={{ fontSize: 12 }}
                    axisLine={{ stroke: '#E2E8F0' }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #E2E8F0',
                      fontSize: '0.8rem',
                    }}
                    labelFormatter={(value) => {
                      const date = new Date(value);
                      return date.toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      });
                    }}
                    formatter={(value, name) => {
                      if (name === 'mean_rating') {
                        return [formatRating(value), 'Mean Rating'];
                      }

                      if (name === 'needs_improvement_percent') {
                        return [
                          formatPercent(value),
                          'Tickets Requiring Review',
                        ];
                      }

                      return [value, name];
                    }}
                  />
                  <Legend
                    formatter={(value) => {
                      if (value === 'mean_rating') return 'Mean Rating';
                      if (value === 'needs_improvement_percent') {
                        return 'Tickets Requiring Review %';
                      }
                      return value;
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="mean_rating"
                    stroke={UI_COLORS.teal}
                    strokeWidth={3}
                    dot={{ r: 5, fill: UI_COLORS.teal }}
                    activeDot={{ r: 7 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="needs_improvement_percent"
                    stroke={UI_COLORS.red}
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={{ r: 4, fill: UI_COLORS.red }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <Box
                sx={{
                  height: 260,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 1,
                }}
              >
                <TrendingUpIcon
                  sx={{
                    fontSize: 46,
                    color: 'text.secondary',
                    opacity: 0.4,
                  }}
                />
                <Typography variant="body2" color="text.secondary">
                  Run at least 2 assessments to see trend data
                </Typography>
              </Box>
            )}
          </CardContent>
        </Card>
      )}
    </Box>
  );
}

export default DashboardPage;