/**
 * client.js
 * =========
 * Axios HTTP client configured for the FastAPI backend.
 * Centralizes all API calls — components never call axios directly.
 * Handles base URL, timeouts, error formatting, and response parsing.
 *
 * Usage:
 *   import api from '../api/client';
 *   const response = await api.getTeams();
 */

import axios from 'axios';

// ---------------------------------------------------------------------------
// Base configuration
// ---------------------------------------------------------------------------

const BASE_URL =  import.meta.env.VITE_API_URL || "";

const axiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 120000, // 2 minutes — assessments can take time
  headers: {
    'Content-Type': 'application/json',
  },
});

// ---------------------------------------------------------------------------
// Response interceptor — unwrap data, format errors
// ---------------------------------------------------------------------------

axiosInstance.interceptors.response.use(
  (response) => response.data,
  (error) => {
    // Build a clean error message
    let message = 'An unexpected error occurred';

    if (error.response) {
      // Server responded with error status
      const data = error.response.data;
      message = data?.detail || data?.error || data?.message || message;
    } else if (error.request) {
      // No response received
      message = 'Cannot connect to server. Is the backend running?';
    } else {
      message = error.message;
    }

    return Promise.reject(new Error(message));
  }
);

// ---------------------------------------------------------------------------
// API methods
// ---------------------------------------------------------------------------

const api = {
  // =========================================================================
  // HEALTH
  // =========================================================================

  /**
   * @brief Check if the backend server is running.
   * @returns {Promise<Object>} Health status object.
   */
  healthCheck: () => axiosInstance.get('/api/health'),

  // =========================================================================
  // CONFIG
  // =========================================================================

  /**
   * @brief Get full application configuration.
   * @returns {Promise<Object>} ConfigResponse with app info, weights, teams.
   */
  getConfig: () => axiosInstance.get('/api/config'),

  /**
   * @brief Update scoring weights.
   * @param {Object} weights - { completeness, length, sentiment, keywords, grammar }
   * @returns {Promise<Object>} Updated ScoringWeightsResponse.
   */
  updateWeights: (weights) =>
    axiosInstance.put('/api/config/weights', weights),

  // =========================================================================
  // TEAMS
  // =========================================================================

  /**
   * @brief Get all configured teams.
   * @returns {Promise<Array>} List of TeamResponse objects.
   */
  getTeams: () => axiosInstance.get('/api/teams'),

  /**
   * @brief Get a specific team by ID.
   * @param {string} teamId - Team identifier (e.g., "wp").
   * @returns {Promise<Object>} TeamResponse object.
   */
  getTeam: (teamId) => axiosInstance.get(`/api/teams/${teamId}`),

  /**
   * @brief Add a new team.
   * @param {string} teamId - New team identifier.
   * @param {Object} teamConfig - Team configuration object.
   * @returns {Promise<Object>} Created TeamResponse.
   */
  addTeam: (teamId, teamConfig) =>
    axiosInstance.post('/api/teams', {
      team_id: teamId,
      team_config: teamConfig,
    }),

  /**
   * @brief Update an existing team (partial update).
   * @param {string} teamId - Team identifier.
   * @param {Object} updates - Fields to update.
   * @returns {Promise<Object>} Updated TeamResponse.
   */
  updateTeam: (teamId, updates) =>
    axiosInstance.put(`/api/teams/${teamId}`, updates),

  /**
   * @brief Toggle a team's enabled/disabled status.
   * @param {string} teamId - Team identifier.
   * @returns {Promise<Object>} TeamToggleResponse.
   */
  toggleTeam: (teamId) =>
    axiosInstance.put(`/api/teams/${teamId}/toggle`),

  /**
   * @brief Delete a team from configuration.
   * @param {string} teamId - Team identifier.
   * @returns {Promise<Object>} MessageResponse.
   */
  deleteTeam: (teamId) =>
    axiosInstance.delete(`/api/teams/${teamId}`),

  // =========================================================================
  // UPLOAD
  // =========================================================================

  /**
   * @brief Upload an input file for a team.
   * @param {string} teamId - Team identifier.
   * @param {File} file - The file object from input or dropzone.
   * @returns {Promise<Object>} UploadResponse with filename, size, path.
   */
  uploadFile: (teamId, file) => {
    const formData = new FormData();
    formData.append('file', file);

    return axiosInstance.post(`/api/upload/${teamId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300000, // 5 minutes for large files
    });
  },

  // =========================================================================
  // ASSESSMENT
  // =========================================================================

  /**
   * @brief Run a new quality assessment.
   * @param {string} teamId - Team identifier.
   * @param {string|null} inputFilename - Optional override filename.
   * @returns {Promise<Object>} AssessmentSummary with results.
   */
  runAssessment: (teamId, inputFilename = null) => {
    const body = { team_id: teamId };
    if (inputFilename) {
      body.input_filename = inputFilename;
    }
    return axiosInstance.post('/api/assess', body);
  },

  /**
   * @brief Get assessment status and summary.
   * @param {number} assessmentId - Assessment ID.
   * @returns {Promise<Object>} AssessmentSummary.
   */
  getAssessment: (assessmentId) =>
    axiosInstance.get(`/api/assess/${assessmentId}`),

  /**
   * @brief Delete an assessment and all its results.
   * @param {number} assessmentId - Assessment ID.
   * @returns {Promise<Object>} MessageResponse.
   */
  deleteAssessment: (assessmentId) =>
    axiosInstance.delete(`/api/assess/${assessmentId}`),

  // =========================================================================
  // RESULTS
  // =========================================================================

  /**
   * @brief Get paginated assessment results.
   * @param {number} assessmentId - Assessment ID.
   * @param {Object} params - { page, page_size, rating, search }
   * @returns {Promise<Object>} PaginatedResults.
   */
  getResults: (assessmentId, params = {}) => {
    const queryParams = {};
    if (params.page) queryParams.page = params.page;
    if (params.pageSize) queryParams.page_size = params.pageSize;
    if (params.rating) queryParams.rating = params.rating;
    if (params.search) queryParams.search = params.search;

    return axiosInstance.get(`/api/results/${assessmentId}`, {
      params: queryParams,
    });
  },

  /**
   * @brief Download assessment output .xlsx file.
   * @param {number} assessmentId - Assessment ID.
   * @returns {Promise<void>} Triggers browser file download.
   */
  downloadResults: async (assessmentId) => {
    const response = await axios.get(
      `${BASE_URL}/api/results/${assessmentId}/download`,
      { responseType: 'blob' }
    );

    // Extract filename from Content-Disposition header
    const contentDisposition = response.headers['content-disposition'];
    let filename = `assessment_${assessmentId}_results.xlsx`;
    if (contentDisposition) {
      // Handle both: filename="file.xlsx" and filename=file.xlsx
      const match = contentDisposition.match(/filename="?([^";\n]+)"?/);
      if (match) {
        filename = match[1].trim();
      }
    }

    // Trigger browser download
    const url = window.URL.createObjectURL(
      new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
    );
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * @brief Get histogram image URL for display.
   * @param {number} assessmentId - Assessment ID.
   * @returns {string} Full URL to the histogram image.
   */
  getHistogramUrl: (assessmentId) =>
    `${BASE_URL}/api/results/${assessmentId}/histogram`,

  // =========================================================================
  // DASHBOARD
  // =========================================================================

  /**
   * @brief Get dashboard data for all teams.
   * @returns {Promise<Object>} DashboardResponse.
   */
  getDashboard: () => axiosInstance.get('/api/dashboard'),

  /**
   * @brief Get dashboard data for a specific team.
   * @param {string} teamId - Team identifier.
   * @returns {Promise<Object>} DashboardResponse.
   */
  getTeamDashboard: (teamId) =>
    axiosInstance.get(`/api/dashboard/${teamId}`),

  /**
   * @brief Get historical trend data.
   * @param {string|null} teamId - Optional team filter.
   * @param {number} limit - Max data points.
   * @returns {Promise<Array>} List of HistoryTrendPoint.
   */
  getTrends: (teamId = null, limit = 20) => {
    const params = { limit };
    if (teamId) params.team_id = teamId;
    return axiosInstance.get('/api/dashboard/trends/all', { params });
  },

  // =========================================================================
  // HISTORY
  // =========================================================================

  /**
   * @brief Get assessment history.
   * @param {Object} params - { team_id, status, date_from, date_to, limit }
   * @returns {Promise<Object>} HistoryResponse.
   */
  getHistory: (params = {}) =>
    axiosInstance.get('/api/history', { params }),

  /**
   * @brief Get quick history summary.
   * @returns {Promise<Object>} Summary statistics.
   */
  getHistorySummary: () => axiosInstance.get('/api/history/summary'),
};

export default api;