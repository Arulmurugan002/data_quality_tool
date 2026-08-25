/**
 * DashboardPage.jsx
 * =================
 * Main dashboard with summary cards, rating distribution bar chart,
 * criteria averages radar/bar chart, and historical trend line chart.
 * Fetches data from the backend on mount and when team filter changes.
 *
 * Layout:
 *   ┌─────────┬─────────┬─────────┬─────────┐
 *   │  Total  │ Assessed│  Mean   │  Needs  │
 *   │ Tickets │ Tickets │ Rating  │ Improve │
 *   ├─────────┴─────────┴─────────┴─────────┤
 *   │  Rating Distribution  │  Criteria Avg  │
 *   ├───────────────────────┴────────────────┤
 *   │         Historical Trend Chart         │
 *   └────────────────────────────────────────┘
 */

import { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Grid,
  Typography,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Skeleton,
  Alert,
  Chip,
} from '@mui/material';

// Icons
import ConfirmationNumberIcon from '@mui/icons-material/ConfirmationNumber';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import StarIcon from '@mui/icons-material/Star';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';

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

/**
 * @brief Dashboard page component.
 * @returns {JSX.Element} Dashboard with cards, charts, and filters.
 */
function DashboardPage() {
  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------
  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState('all');
  const [dashboard, setDashboard] = useState(null);
  const [trendData, setTrendData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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
  // Fetch dashboard data when team selection changes
  // -------------------------------------------------------------------------
  useEffect(() => {
    const fetchDashboard = async () => {
      setLoading(true);
      setError(null);

      try {
        // Fetch dashboard data
        const teamId = selectedTeam === 'all' ? null : selectedTeam;
        const dashboardData = teamId
          ? await api.getTeamDashboard(teamId)
          : await api.getDashboard();

        setDashboard(dashboardData);

        // Fetch trend data
        const trends = await api.getTrends(teamId, 20);
        setTrendData(trends || []);
      } catch (err) {
        setError(err.message);
        setDashboard(null);
        setTrendData([]);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboard();
  }, [selectedTeam]);

  // -------------------------------------------------------------------------
  // Summary cards data
  // -------------------------------------------------------------------------
  const summaryCards = [
    {
      title: 'Total Tickets',
      value: dashboard?.total_tickets ?? 0,
      icon: <ConfirmationNumberIcon sx={{ fontSize: 32 }} />,
      color: '#003366',
      bgColor: '#E8EEF4',
    },
    {
      title: 'Assessed Tickets',
      value: dashboard?.assessed_tickets ?? 0,
      icon: <CheckCircleIcon sx={{ fontSize: 32 }} />,
      color: '#009999',
      bgColor: '#E6F5F5',
    },
    {
      title: 'Mean Rating',
      value: dashboard?.mean_rating
        ? dashboard.mean_rating.toFixed(2)
        : 'N/A',
      icon: <StarIcon sx={{ fontSize: 32 }} />,
      color: '#FFB347',
      bgColor: '#FFF8E8',
      suffix: '/ 5.0',
    },
    {
      title: 'Needs Improvement',
      value: dashboard?.needs_improvement_count ?? 0,
      icon: <WarningAmberIcon sx={{ fontSize: 32 }} />,
      color: '#FF6B6B',
      bgColor: '#FFEBEE',
      suffix: dashboard?.needs_improvement_percent
        ? `(${dashboard.needs_improvement_percent.toFixed(1)}%)`
        : '',
    },
  ];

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
            Dashboard
          </Typography>
          <Typography variant="subtitle1">
            Quality assessment overview and statistics
          </Typography>
        </Box>

        {/* Team filter */}
        <FormControl size="small" sx={{ minWidth: 200 }}>
          <InputLabel>Team</InputLabel>
          <Select
            value={selectedTeam}
            label="Team"
            onChange={(e) => setSelectedTeam(e.target.value)}
          >
            <MenuItem value="all">All Teams</MenuItem>
            {teams.map((team) => (
              <MenuItem key={team.team_id} value={team.team_id}>
                {team.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      {/* ================================================================= */}
      {/* Error Alert                                                       */}
      {/* ================================================================= */}
      {error && (
        <Alert severity="info" sx={{ mb: 3 }}>
          {error === 'Cannot connect to server. Is the backend running?'
            ? error
            : 'No assessment data available yet. Run an assessment to see dashboard statistics.'}
        </Alert>
      )}

      {/* ================================================================= */}
      {/* Summary Cards                                                     */}
      {/* ================================================================= */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {summaryCards.map((card, index) => (
          <Grid size={{ xs: 12, sm: 6, md: 3 }} key={index}>
            {loading ? (
              <Skeleton
                variant="rounded"
                height={130}
                sx={{ borderRadius: 3 }}
              />
            ) : (
              <Card
                sx={{
                  height: '100%',
                  border: 'none',
                  background: `linear-gradient(135deg, ${card.bgColor} 0%, white 100%)`,
                }}
              >
                <CardContent sx={{ p: 2.5 }}>
                  <Box
                    sx={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                    }}
                  >
                    <Box>
                      <Typography
                        variant="subtitle2"
                        sx={{
                          color: 'text.secondary',
                          mb: 0.5,
                          fontSize: '0.75rem',
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                        }}
                      >
                        {card.title}
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
                        <Typography
                          variant="h4"
                          sx={{
                            fontWeight: 800,
                            color: card.color,
                            fontSize: '1.8rem',
                          }}
                        >
                          {card.value}
                        </Typography>
                        {card.suffix && (
                          <Typography
                            variant="caption"
                            sx={{ color: 'text.secondary' }}
                          >
                            {card.suffix}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                    <Box
                      sx={{
                        color: card.color,
                        opacity: 0.7,
                      }}
                    >
                      {card.icon}
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            )}
          </Grid>
        ))}
      </Grid>

      {/* ================================================================= */}
      {/* Charts Row — Rating Distribution + Criteria Averages              */}
      {/* ================================================================= */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {/* Rating Distribution Bar Chart */}
        <Grid size={{ xs: 12, md: 7 }}>
          {loading ? (
            <Skeleton
              variant="rounded"
              height={350}
              sx={{ borderRadius: 3 }}
            />
          ) : (
            <Card sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Rating Distribution
                </Typography>
                <Typography variant="subtitle2" sx={{ mb: 2 }}>
                  Number of tickets per quality rating
                </Typography>

                {dashboard?.rating_distribution?.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart
                      data={dashboard.rating_distribution}
                      margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E0E3E8" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12 }}
                        axisLine={{ stroke: '#E0E3E8' }}
                      />
                      <YAxis
                        tick={{ fontSize: 12 }}
                        axisLine={{ stroke: '#E0E3E8' }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 8,
                          border: '1px solid #E0E3E8',
                          fontSize: '0.8rem',
                        }}
                        formatter={(value, name) => [value, 'Tickets']}
                      />
                      <Bar
                        dataKey="count"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={60}
                      >
                        {dashboard.rating_distribution.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={RATING_COLORS[entry.rating] || '#999'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Box
                    sx={{
                      height: 260,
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

        {/* Criteria Averages Bar Chart */}
        <Grid size={{ xs: 12, md: 5 }}>
          {loading ? (
            <Skeleton
              variant="rounded"
              height={350}
              sx={{ borderRadius: 3 }}
            />
          ) : (
            <Card sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Criteria Averages
                </Typography>
                <Typography variant="subtitle2" sx={{ mb: 2 }}>
                  Average score per assessment criteria
                </Typography>

                {dashboard?.criteria_averages?.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart
                      data={dashboard.criteria_averages}
                      layout="vertical"
                      margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E0E3E8" />
                      <XAxis
                        type="number"
                        domain={[0, 1]}
                        tick={{ fontSize: 12 }}
                        axisLine={{ stroke: '#E0E3E8' }}
                      />
                      <YAxis
                        type="category"
                        dataKey="criteria"
                        tick={{ fontSize: 12 }}
                        width={90}
                        axisLine={{ stroke: '#E0E3E8' }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 8,
                          border: '1px solid #E0E3E8',
                          fontSize: '0.8rem',
                        }}
                        formatter={(value) => [value.toFixed(3), 'Avg Score']}
                      />
                      <Bar
                        dataKey="average_score"
                        radius={[0, 6, 6, 0]}
                        maxBarSize={30}
                      >
                        {dashboard.criteria_averages.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={CHART_COLORS[index % CHART_COLORS.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Box
                    sx={{
                      height: 260,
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

      {/* ================================================================= */}
      {/* Trend Chart                                                       */}
      {/* ================================================================= */}
      {loading ? (
        <Skeleton
          variant="rounded"
          height={350}
          sx={{ borderRadius: 3 }}
        />
      ) : (
        <Card>
          <CardContent>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                mb: 2,
              }}
            >
              <Box>
                <Typography variant="h6" gutterBottom sx={{ mb: 0 }}>
                  Quality Trend
                </Typography>
                <Typography variant="subtitle2">
                  Mean rating over time
                </Typography>
              </Box>
              <Chip
                icon={<TrendingUpIcon />}
                label={`${trendData.length} assessments`}
                size="small"
                variant="outlined"
                color="primary"
              />
            </Box>

            {trendData.length > 1 ? (
              <ResponsiveContainer width="100%" height={280}>
                <LineChart
                  data={trendData}
                  margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E0E3E8" />
                  <XAxis
                    dataKey="created_at"
                    tick={{ fontSize: 11 }}
                    axisLine={{ stroke: '#E0E3E8' }}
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
                    axisLine={{ stroke: '#E0E3E8' }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #E0E3E8',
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
                      if (name === 'mean_rating')
                        return [value?.toFixed(2), 'Mean Rating'];
                      if (name === 'needs_improvement_percent')
                        return [value?.toFixed(1) + '%', 'Needs Improvement'];
                      return [value, name];
                    }}
                  />
                  <Legend
                    formatter={(value) => {
                      if (value === 'mean_rating') return 'Mean Rating';
                      if (value === 'needs_improvement_percent')
                        return 'Needs Improvement %';
                      return value;
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="mean_rating"
                    stroke="#009999"
                    strokeWidth={3}
                    dot={{ r: 5, fill: '#009999' }}
                    activeDot={{ r: 7 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="needs_improvement_percent"
                    stroke="#FF6B6B"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={{ r: 4, fill: '#FF6B6B' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <Box
                sx={{
                  height: 280,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 1,
                }}
              >
                <TrendingUpIcon
                  sx={{ fontSize: 48, color: 'text.secondary', opacity: 0.4 }}
                />
                <Typography variant="body2" color="text.secondary">
                  Run at least 2 assessments to see trend data
                </Typography>
              </Box>
            )}
          </CardContent>
        </Card>
      )}

      {/* ================================================================= */}
      {/* Latest Assessment Info                                            */}
      {/* ================================================================= */}
      {!loading && dashboard?.latest_assessment && (
        <Card sx={{ mt: 2.5 }}>
          <CardContent sx={{ py: 2 }}>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 1,
              }}
            >
              <Typography variant="subtitle2" color="text.secondary">
                Latest Assessment: #{dashboard.latest_assessment.id} —{' '}
                {dashboard.latest_assessment.team_name} —{' '}
                {dashboard.latest_assessment.input_filename}
              </Typography>
              <Chip
                label={new Date(
                  dashboard.latest_assessment.created_at
                ).toLocaleString()}
                size="small"
                variant="outlined"
              />
            </Box>
          </CardContent>
        </Card>
      )}
    </Box>
  );
}

export default DashboardPage;