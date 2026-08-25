# Siemens Data Quality Assessment Tool (DQT)

A full-stack web application for assessing and monitoring data quality across Siemens datasets. Upload input files, run automated quality assessments, view detailed results with visualizations, manage configuration rules, and track historical trends.

---

## Features

- **File Upload** - Upload CSV/Excel files for quality assessment
- **Automated Assessment** - Run configurable quality checks against uploaded data
- **Interactive Dashboard** - Visualize quality scores, trends, and distributions
- **Detailed Results** - Drill down into individual quality metrics and issues
- **Configuration Management** - Customize quality rules and thresholds
- **History Tracking** - Track quality trends over time
- **Export Results** - Download assessment reports

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 18, Vite, Tailwind CSS |
| **Backend** | Python, FastAPI, Uvicorn |
| **Database** | SQLite |
| **Package Manager** | uv (fast) with pip fallback |

---

## Prerequisites

| Requirement | Version | Download |
|-------------|---------|----------|
| **Python** | 3.10 or higher | [python.org](https://www.python.org/downloads/) |
| **Node.js** | 18 or higher | [nodejs.org](https://nodejs.org/) |

> **Note:** During Python installation, make sure to check **"Add Python to PATH"**.

---

## Quick Start

### 1. Clone the Repository

```bash
git clone https://github.com/siemens/data-quality-tool.git
cd data-quality-tool
```

### 2. Run Setup (First Time Only)

Double-click **`setup.bat`** or run from command prompt:

```bash
setup.bat
```

This will automatically:
- Create a Python virtual environment (`venv/`)
- Install `uv` package manager for fast dependency installation
- Install all Python dependencies from `requirements.txt`
- Install Node.js dependencies (`frontend/node_modules/`)
- Build the React frontend for production (`frontend/dist/`)

> Setup takes approximately 2-3 minutes on first run.

### 3. Start the Application

Double-click **`start.bat`** or run from command prompt:

```bash
start.bat
```

This will:
- Start the FastAPI server on port 8000
- Open your browser at [http://localhost:8000](http://localhost:8000)

### 4. Stop the Application

Press **any key** in the `start.bat` console window.

---

## Project Structure

```
data_quality_tool/
├── backend/                    # Python backend (FastAPI)
│   ├── app.py                  # Application entry point
│   ├── models/                 # Database models
│   ├── routes/                 # API route handlers
│   │   ├── upload.py           # File upload endpoints
│   │   ├── assess.py           # Assessment endpoints
│   │   ├── results.py          # Results endpoints
│   │   ├── dashboard.py        # Dashboard endpoints
│   │   ├── config_routes.py    # Configuration endpoints
│   │   └── history.py          # History endpoints
│   └── ...
│
├── config/                     # Configuration files
│
├── data/                       # Data storage
│   ├── uploads/                # Uploaded input files
│   ├── results/                # Assessment results
│   └── exports/                # Exported reports
│
├── frontend/                   # React frontend (Vite)
│   ├── src/                    # React source code
│   │   ├── api/                # API client
│   │   ├── components/         # React components
│   │   └── ...
│   ├── package.json            # Node.js dependencies
│   ├── vite.config.js          # Vite configuration
│   ├── .env                    # Dev environment variables
│   └── .env.production         # Production environment variables
│
├── src/                        # Additional source modules
├── logs/                       # Application logs
│
├── main.py                     # Alternative entry point
├── requirements.txt            # Python dependencies
├── setup.bat                   # First-time setup script
├── start.bat                   # Start application script
├── readme.md                   # This file
└── .gitignore                  # Git ignore rules
```

---

## API Documentation

Once the server is running, interactive API docs are available at:

| Documentation | URL |
|--------------|-----|
| **Swagger UI** | [http://localhost:8000/docs](http://localhost:8000/docs) |
| **ReDoc** | [http://localhost:8000/redoc](http://localhost:8000/redoc) |
| **Health Check** | [http://localhost:8000/api/health](http://localhost:8000/api/health) |

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Health check |
| `POST` | `/api/upload` | Upload input file |
| `POST` | `/api/assess` | Run quality assessment |
| `GET` | `/api/results` | Get assessment results |
| `GET` | `/api/dashboard` | Get dashboard data |
| `GET` | `/api/config` | Get configuration |
| `PUT` | `/api/config` | Update configuration |
| `GET` | `/api/history` | Get assessment history |

---

## Development

### Running in Development Mode

For active development with hot-reload:

**Terminal 1 - Backend:**
```bash
.\venv\Scripts\activate
python -m uvicorn backend.app:app --reload --port 8000
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

Frontend dev server runs at [http://localhost:5173](http://localhost:5173) with API proxy to port 8000.

### Re-running Setup

If you pull new code with dependency changes:
```bash
setup.bat
```

Setup is smart enough to skip steps that are already done (e.g., won't recreate venv if it exists).

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| `setup.bat` closes immediately | Open Command Prompt, `cd` to project folder, run `setup.bat` manually to see errors |
| Port 8000 already in use | Close other applications using port 8000, or check Task Manager for orphaned Python processes |
| `python` not found | Ensure Python is installed and added to PATH. Restart your terminal after installation |
| `node` not found | Ensure Node.js is installed. Restart your terminal after installation |
| Frontend not loading | Run `setup.bat` again to rebuild the frontend |
| API returns 500 error | Check the `start.bat` console window for error details |

---

## Version

**v2.0.0**

---

## License

Internal - Siemens AG. All rights reserved.
