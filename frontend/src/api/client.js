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
 *   const dashboard = await api.compliance.getDashboard();
 */

import axios from 'axios';

// ---------------------------------------------------------------------------
// Base configuration
// ---------------------------------------------------------------------------

const BASE_URL = import.meta.env.VITE_API_URL || '';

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
    let message = 'An unexpected error occurred';

    if (error.response) {
      const data = error.response.data;
      message = data?.detail || data?.error || data?.message || message;
    } else if (error.request) {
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
   * @param {string} teamId - Team identifier, e.g. "wp".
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
   * @brief Update an existing team.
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
   * @param {File} file - File object from input/dropzone.
   * @returns {Promise<Object>} UploadResponse with filename, size, path.
   */
  uploadFile: (teamId, file) => {
    const formData = new FormData();

    formData.append('file', file);

    // Browser File.lastModified is milliseconds since epoch.
    // Backend upload route converts this to a datetime and returns it as
    // file_last_modified. Compliance uses that as the default reference date.
    formData.append('file_last_modified', String(file.lastModified));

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
   * @param {Object} params - { page, pageSize, rating, search }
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

    const contentDisposition = response.headers['content-disposition'];

    let filename = `assessment_${assessmentId}_results.xlsx`;

    if (contentDisposition) {
      const match = contentDisposition.match(/filename="?([^";\n]+)"?/);
      if (match) {
        filename = match[1].trim();
      }
    }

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

    if (teamId) {
      params.team_id = teamId;
    }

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

  // =========================================================================
  // COMPLIANCE
  // =========================================================================

  compliance: {
    // -----------------------------------------------------------------------
    // Assessment
    // -----------------------------------------------------------------------

    /**
     * @brief Run a new compliance assessment.
     * @param {string} teamId - Team identifier.
     * @param {string|null} inputFilename - Optional override filename.
     * @param {number|null} workNotesDays - Override work notes threshold.
     * @param {number|null} agedDays - Override aged ticket threshold.
     * @param {string|null} fileLastModified - Uploaded file modified timestamp from backend upload response.
     * @param {string|null} referenceDate - Optional manual date-only reference date in YYYY-MM-DD format.
     * @returns {Promise<Object>} ComplianceAssessmentSummary.
     *
     * @details
     * If referenceDate is provided, backend uses it for compliance calculation.
     * If referenceDate is not provided, backend uses fileLastModified.
     * If both are missing, backend falls back to current server date.
     */
    runAssessment: (
      teamId,
      inputFilename = null,
      workNotesDays = null,
      agedDays = null,
      fileLastModified = null,
      referenceDate = null
    ) => {
      const body = { team_id: teamId };

      if (inputFilename) {
        body.input_filename = inputFilename;
      }

      if (workNotesDays !== null && workNotesDays !== undefined) {
        body.work_notes_freshness_days = workNotesDays;
      }

      if (agedDays !== null && agedDays !== undefined) {
        body.aged_ticket_days = agedDays;
      }

      if (fileLastModified !== null && fileLastModified !== undefined) {
        body.file_last_modified = fileLastModified;
      }

      // Manual reference date is date-only, e.g. "2026-09-25".
      // Send only when user explicitly selects a date.
      if (referenceDate !== null && referenceDate !== undefined && referenceDate !== '') {
        body.reference_date = referenceDate;
      }

      return axiosInstance.post('/api/compliance/assess', body);
    },

    /**
     * @brief Get compliance assessment summary by ID.
     * @param {number} assessmentId - Compliance assessment ID.
     * @returns {Promise<Object>} ComplianceAssessmentSummary.
     */
    getAssessment: (assessmentId) =>
      axiosInstance.get(`/api/compliance/assess/${assessmentId}`),

    /**
     * @brief Delete a compliance assessment and all its results.
     * @param {number} assessmentId - Compliance assessment ID.
     * @returns {Promise<Object>} MessageResponse.
     */
    deleteAssessment: (assessmentId) =>
      axiosInstance.delete(`/api/compliance/assess/${assessmentId}`),

    // -----------------------------------------------------------------------
    // Results
    // -----------------------------------------------------------------------

    /**
     * @brief Get paginated compliance results.
     * @param {number} assessmentId - Compliance assessment ID.
     * @param {Object} params - { page, pageSize, state, complianceStatus, search }
     * @returns {Promise<Object>} PaginatedComplianceResults.
     */
    getResults: (assessmentId, params = {}) => {
      const queryParams = {};

      if (params.page) {
        queryParams.page = params.page;
      }

      if (params.pageSize) {
        queryParams.page_size = params.pageSize;
      }

      if (params.state) {
        queryParams.state = params.state;
      }

      if (params.complianceStatus) {
        queryParams.compliance_status = params.complianceStatus;
      }

      if (params.search) {
        queryParams.search = params.search;
      }

      return axiosInstance.get(`/api/compliance/results/${assessmentId}`, {
        params: queryParams,
      });
    },

    // -----------------------------------------------------------------------
    // Dashboard
    // -----------------------------------------------------------------------

    /**
     * @brief Get compliance dashboard data from latest assessment.
     * @param {string|null} teamId - Optional team filter.
     * @returns {Promise<Object>} ComplianceDashboardResponse.
     */
    getDashboard: (teamId = null) => {
      const params = {};

      if (teamId) {
        params.team_id = teamId;
      }

      return axiosInstance.get('/api/compliance/dashboard', { params });
    },

    /**
     * @brief Get aged tickets for an assessment.
     * @param {number} assessmentId - Compliance assessment ID.
     * @param {string|null} dateFrom - Filter opened after, YYYY-MM-DD.
     * @param {string|null} dateTo - Filter opened before, YYYY-MM-DD.
     * @returns {Promise<Array>} List of AgedTicketItem.
     */
    getAgedTickets: (assessmentId, dateFrom = null, dateTo = null) => {
      const params = {};

      if (dateFrom) {
        params.date_from = dateFrom;
      }

      if (dateTo) {
        params.date_to = dateTo;
      }

      return axiosInstance.get(`/api/compliance/aged-tickets/${assessmentId}`, {
        params,
      });
    },

    /**
     * @brief Get work notes issues for an assessment.
     * @param {number} assessmentId - Compliance assessment ID.
     * @returns {Promise<Array>} List of WorkNotesIssueItem.
     */
    getWorkNotesIssues: (assessmentId) =>
      axiosInstance.get(`/api/compliance/work-notes/${assessmentId}`),

    // -----------------------------------------------------------------------
    // Export
    // -----------------------------------------------------------------------

    /**
     * @brief Download compliance Excel report.
     * @param {number} assessmentId - Compliance assessment ID.
     * @returns {Promise<void>} Triggers browser file download.
     */
    downloadReport: async (assessmentId) => {
      const response = await axios.get(
        `${BASE_URL}/api/compliance/export/${assessmentId}`,
        { responseType: 'blob' }
      );

      const contentDisposition = response.headers['content-disposition'];

      let filename = `compliance_report_${assessmentId}.xlsx`;

      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^";\n]+)"?/);
        if (match) {
          filename = match[1].trim();
        }
      }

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
     * @brief Download separate aged tickets Excel report.
     * @param {number} assessmentId - Compliance assessment ID.
     * @param {string|null} dateFrom - Optional opened-date filter start, YYYY-MM-DD.
     * @param {string|null} dateTo - Optional opened-date filter end, YYYY-MM-DD.
     * @returns {Promise<void>} Triggers browser file download.
     *
     * @details
     * This endpoint respects the same From/To date filters used on the
     * Aged Tickets tab in the Ticket Compliance page.
     */
    downloadAgedTicketsReport: async (
      assessmentId,
      dateFrom = null,
      dateTo = null
    ) => {
      const params = {};

      if (dateFrom) {
        params.date_from = dateFrom;
      }

      if (dateTo) {
        params.date_to = dateTo;
      }

      const response = await axios.get(
        `${BASE_URL}/api/compliance/export/${assessmentId}/aged-tickets`,
        {
          responseType: 'blob',
          params,
        }
      );

      const contentDisposition = response.headers['content-disposition'];

      let filename = `aged_tickets_report_${assessmentId}.xlsx`;

      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^";\n]+)"?/);
        if (match) {
          filename = match[1].trim();
        }
      }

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
     * @brief Download separate work notes issues Excel report.
     * @param {number} assessmentId - Compliance assessment ID.
     * @returns {Promise<void>} Triggers browser file download.
     *
     * @details
     * Downloads only tickets where work notes are stale or missing.
     */
    downloadWorkNotesIssuesReport: async (assessmentId) => {
      const response = await axios.get(
        `${BASE_URL}/api/compliance/export/${assessmentId}/work-notes`,
        { responseType: 'blob' }
      );

      const contentDisposition = response.headers['content-disposition'];

      let filename = `work_notes_issues_report_${assessmentId}.xlsx`;

      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?([^";\n]+)"?/);
        if (match) {
          filename = match[1].trim();
        }
      }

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
    
    // -----------------------------------------------------------------------
    // History
    // -----------------------------------------------------------------------

    /**
     * @brief Get compliance assessment history.
     * @param {string|null} teamId - Optional team filter.
     * @param {number} limit - Max records to return.
     * @returns {Promise<Object>} ComplianceHistoryResponse.
     */
    getHistory: (teamId = null, limit = 20) => {
      const params = { limit };

      if (teamId) {
        params.team_id = teamId;
      }

      return axiosInstance.get('/api/compliance/history', { params });
    },

    // -----------------------------------------------------------------------
    // Config
    // -----------------------------------------------------------------------

    /**
     * @brief Get compliance configuration.
     * @returns {Promise<Object>} ComplianceConfigResponse.
     */
    getConfig: () => axiosInstance.get('/api/compliance/config'),

    /**
     * @brief Update compliance thresholds.
     * @param {Object} thresholds - { work_notes_freshness_days, aged_ticket_days }
     * @returns {Promise<Object>} MessageResponse.
     */
    updateThresholds: (thresholds) =>
      axiosInstance.put('/api/compliance/config/thresholds', thresholds),
  },
};

export default api;