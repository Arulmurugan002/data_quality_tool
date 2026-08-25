"""
database.py
===========
SQLite database setup using SQLAlchemy ORM.
Defines the Assessment and AssessmentResult tables.
Handles database creation, session management, and connection lifecycle.

Usage:
    from backend.models.database import get_db, engine, Assessment, AssessmentResult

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
    @brief Stores metadata for each assessment run.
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
    @brief Stores individual ticket assessment results.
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
# Database initialization
# ---------------------------------------------------------------------------

def init_db() -> None:
    """
    @brief Create all database tables if they don't exist.
    @return None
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