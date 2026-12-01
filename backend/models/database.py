"""
database.py
===========
SQLite database setup using SQLAlchemy ORM.
Defines the Assessment, AssessmentResult, ComplianceAssessment,
and ComplianceResult tables.
Handles database creation, session management, and connection lifecycle.

Usage:
    from backend.models.database import get_db, engine, Assessment, AssessmentResult
    from backend.models.database import ComplianceAssessment, ComplianceResult

    # FastAPI dependency injection
    def my_route(db: Session = Depends(get_db)):
        ...
"""

import os
from datetime import datetime

from sqlalchemy import (
    create_engine,
    Column,
    Integer,
    Float,
    String,
    Boolean,
    DateTime,
    Text,
    ForeignKey,
)
from sqlalchemy.orm import declarative_base, sessionmaker, relationship

# ---------------------------------------------------------------------------
# Database configuration
# ---------------------------------------------------------------------------

# Resolve path: project_root/data/dqt.db
DATABASE_DIR = os.path.join(
    os.path.dirname(                        # backend/models/
        os.path.dirname(                    # backend/
            os.path.dirname(                # project_root/
                os.path.abspath(__file__)
            )
        )
    ),
    "data"
)
os.makedirs(DATABASE_DIR, exist_ok=True)

DATABASE_URL = f"sqlite:///{os.path.join(DATABASE_DIR, 'dqt.db')}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},  # Required for SQLite + FastAPI
    echo=False,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------

class Assessment(Base):
    """
    @brief Stores metadata for each quality assessment run.
    @details One row per assessment execution.
             Links to many AssessmentResult rows.
    """
    __tablename__ = "assessments"

    id = Column(Integer, primary_key=True, autoincrement=True)
    team_id = Column(String(50), nullable=False, index=True)
    team_name = Column(String(100), nullable=False)
    input_filename = Column(String(255), nullable=False)
    total_input_count = Column(Integer, nullable=False, default=0)
    system_closed_count = Column(Integer, nullable=False, default=0)
    assessed_count = Column(Integer, nullable=False, default=0)
    mean_rating = Column(Float, nullable=True)
    median_rating = Column(Float, nullable=True)
    std_rating = Column(Float, nullable=True)
    needs_improvement_count = Column(Integer, nullable=True, default=0)
    needs_improvement_percent = Column(Float, nullable=True, default=0.0)
    output_filepath = Column(String(500), nullable=True)
    histogram_filepath = Column(String(500), nullable=True)
    status = Column(
        String(20), nullable=False, default="pending"
    )  # pending | running | completed | failed
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)

    # Relationship — one assessment has many results
    results = relationship(
        "AssessmentResult",
        back_populates="assessment",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )

    def __repr__(self) -> str:
        return (
            f"<Assessment(id={self.id}, team={self.team_id}, "
            f"status={self.status}, created={self.created_at})>"
        )

class AssessmentResult(Base):
    """
    @brief Stores individual ticket quality assessment results.
    @details One row per assessed ticket.
             Linked to parent Assessment via foreign key.
    """
    __tablename__ = "assessment_results"

    id = Column(Integer, primary_key=True, autoincrement=True)
    assessment_id = Column(
        Integer, ForeignKey("assessments.id"), nullable=False, index=True
    )
    incident_number = Column(String(50), nullable=False)
    resolved_by = Column(String(200), nullable=True)
    resolution_notes = Column(Text, nullable=True)
    quality_rating = Column(Integer, nullable=False)
    overall_score = Column(Float, nullable=False)
    completeness = Column(Float, nullable=False)
    length = Column(Float, nullable=False)
    sentiment = Column(Float, nullable=False)
    keywords = Column(Float, nullable=False)
    grammar = Column(Float, nullable=False)
    issues = Column(Text, nullable=True)
    needs_improvement = Column(Boolean, nullable=False, default=False)
    reopen_info = Column(String(50), nullable=True)

    # Relationship — each result belongs to one assessment
    assessment = relationship("Assessment", back_populates="results")

    def __repr__(self) -> str:
        return (
            f"<AssessmentResult(id={self.id}, "
            f"ticket={self.incident_number}, "
            f"rating={self.quality_rating})>"
        )

# ---------------------------------------------------------------------------
# Models — Ticket Compliance (NEW)
# ---------------------------------------------------------------------------

class ComplianceAssessment(Base):
    """
    @brief Stores metadata for each compliance assessment run.
    @details One row per compliance assessment execution.
             Links to many ComplianceResult rows.
             Tracks overall compliance statistics for active tickets.
    """
    __tablename__ = "compliance_assessments"

    id = Column(Integer, primary_key=True, autoincrement=True)

    # Team identification
    team_id = Column(String(50), nullable=False, index=True)
    team_name = Column(String(100), nullable=False)

    # Input file info
    input_filename = Column(String(255), nullable=False)

    file_last_modified = Column(DateTime, nullable=True,
                                 comment="Last modified timestamp of the uploaded file from user's PC")
    # Ticket counts
    total_input_count = Column(Integer, nullable=False, default=0,
                               comment="Total tickets in the uploaded file")
    active_ticket_count = Column(Integer, nullable=False, default=0,
                                  comment="Tickets in active states (assessed)")
    excluded_ticket_count = Column(Integer, nullable=False, default=0,
                                    comment="Tickets in excluded states (skipped)")

    # Compliance summary scores
    compliant_count = Column(Integer, nullable=False, default=0,
                              comment="Tickets scoring 3/3")
    partial_compliant_count = Column(Integer, nullable=False, default=0,
                                      comment="Tickets scoring 1-2/3")
    non_compliant_count = Column(Integer, nullable=False, default=0,
                                  comment="Tickets scoring 0/3")
    mean_compliance_score = Column(Float, nullable=True,
                                    comment="Average compliance score across all active tickets")

    # Check-level aggregates
    reopen_pass_count = Column(Integer, nullable=False, default=0,
                                comment="Tickets that passed reopen check")
    reopen_fail_count = Column(Integer, nullable=False, default=0,
                                comment="Tickets that failed reopen check")
    work_notes_pass_count = Column(Integer, nullable=False, default=0,
                                    comment="Tickets with fresh work notes")
    work_notes_fail_count = Column(Integer, nullable=False, default=0,
                                    comment="Tickets with stale/missing work notes")
    aged_pass_count = Column(Integer, nullable=False, default=0,
                              comment="Tickets within age threshold")
    aged_fail_count = Column(Integer, nullable=False, default=0,
                              comment="Tickets exceeding age threshold")

    # Thresholds used (snapshot — so historical records show what config was active)
    threshold_work_notes_days = Column(Integer, nullable=False, default=2,
                                        comment="Work notes freshness threshold used")
    threshold_aged_days = Column(Integer, nullable=False, default=7,
                                  comment="Aged ticket threshold used")

    # Output file path for downloadable Excel report
    output_filepath = Column(String(500), nullable=True)

    # Status tracking
    status = Column(String(20), nullable=False, default="pending")
    # pending | running | completed | failed
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)

    # Relationship — one compliance assessment has many results
    results = relationship(
        "ComplianceResult",
        back_populates="compliance_assessment",
        cascade="all, delete-orphan",
        lazy="dynamic",
    )

    def __repr__(self) -> str:
        return (
            f"<ComplianceAssessment(id={self.id}, team={self.team_id}, "
            f"active={self.active_ticket_count}, "
            f"status={self.status}, created={self.created_at})>"
        )

class ComplianceResult(Base):
    """
    @brief Stores individual ticket compliance scoring results.
    @details One row per active ticket assessed for compliance.
             Linked to parent ComplianceAssessment via foreign key.
             Stores per-check scores and work notes metadata.
    """
    __tablename__ = "compliance_results"

    id = Column(Integer, primary_key=True, autoincrement=True)

    # Parent link
    compliance_assessment_id = Column(
        Integer,
        ForeignKey("compliance_assessments.id"),
        nullable=False,
        index=True,
    )

    # Ticket identification
    incident_number = Column(String(50), nullable=False, index=True)
    state = Column(String(50), nullable=False,
                   comment="Ticket state at time of assessment")
    priority = Column(String(50), nullable=True)
    category = Column(String(200), nullable=True)
    short_description = Column(Text, nullable=True)

    # Assignment info
    assigned_to = Column(String(200), nullable=True)
    assignment_group = Column(String(200), nullable=True)

    # Date fields
    opened_date = Column(DateTime, nullable=True,
                          comment="When the ticket was created/opened")
    last_updated_date = Column(DateTime, nullable=True,
                                comment="When the ticket was last updated (system)")

    # --- Scoring: Check 1 — Reopen ---
    reopen_count = Column(Integer, nullable=False, default=0,
                           comment="Number of times ticket was reopened")
    reopen_score = Column(Integer, nullable=False, default=1,
                           comment="1 = not reopened (good), 0 = reopened (bad)")
    last_reopened_at = Column(DateTime, nullable=True)
    last_reopened_by = Column(String(200), nullable=True)

    # --- Scoring: Check 2 — Work Notes Freshness ---
    work_notes_score = Column(Integer, nullable=False, default=0,
                               comment="1 = updated within threshold, 0 = stale/missing")
    last_work_note_time = Column(DateTime, nullable=True,
                                  comment="Timestamp of latest HUMAN work note entry")
    last_work_note_by = Column(String(200), nullable=True,
                                comment="Who wrote the latest human work note")
    work_notes_days_since = Column(Float, nullable=True,
                                    comment="Days since last human work note update")
    has_work_notes = Column(Boolean, nullable=False, default=False,
                             comment="Whether any work notes exist at all")
    human_work_notes_count = Column(Integer, nullable=False, default=0,
                                     comment="Count of non-System work note entries")

    # --- Scoring: Check 3 — Aged Ticket ---
    aged_score = Column(Integer, nullable=False, default=1,
                         comment="1 = within threshold (good), 0 = aged (bad)")
    days_open = Column(Float, nullable=True,
                        comment="Number of days the ticket has been open")

    # --- Total Compliance Score ---
    total_score = Column(Integer, nullable=False, default=0,
                          comment="Sum of reopen_score + work_notes_score + aged_score (max 3)")
    compliance_status = Column(String(20), nullable=False, default="non_compliant",
                                comment="compliant | partial | non_compliant")

    # Relationship — each result belongs to one compliance assessment
    compliance_assessment = relationship(
        "ComplianceAssessment", back_populates="results"
    )

    def __repr__(self) -> str:
        return (
            f"<ComplianceResult(id={self.id}, "
            f"ticket={self.incident_number}, "
            f"score={self.total_score}/3, "
            f"status={self.compliance_status})>"
        )

# ---------------------------------------------------------------------------
# Database initialization
# ---------------------------------------------------------------------------

def init_db() -> None:
    """
    @brief Create all database tables if they don't exist.
    @return None
    @details Creates both quality assessment and compliance tables.
    """
    Base.metadata.create_all(bind=engine)

# ---------------------------------------------------------------------------
# FastAPI dependency injection
# ---------------------------------------------------------------------------

def get_db():
    """
    @brief FastAPI dependency that provides a database session.
    @return Generator yielding a SQLAlchemy Session.
    @details
    Creates a new session for each request and ensures it is
    closed after the request completes, even if an error occurs.

    Usage in route:
        @router.get("/example")
        def example(db: Session = Depends(get_db)):
            ...
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# Auto-initialize tables on import
init_db()