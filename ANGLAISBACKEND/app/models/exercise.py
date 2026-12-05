from datetime import datetime, timezone
from sqlalchemy.orm import deferred

from sqlalchemy import Column, DateTime, ForeignKey, Integer, LargeBinary, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow():
    """Heure UTC sans fuseau (comme le reste de la base sur Render)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Exercise(Base):
    __tablename__ = "exercises"

    id = Column(Integer, primary_key=True)
    title = Column(String, nullable=False)
    instructions = Column(Text, nullable=False)
    response_type = Column(String(10), nullable=False)  # "text" ou "audio"
    section = Column(String(20), nullable=False)        # "debate", "news", ...
    deadline = Column(DateTime, nullable=False)         # en UTC
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    author = relationship("User", foreign_keys=[created_by])
    submissions = relationship("ExerciseSubmission", back_populates="exercise", cascade="all, delete-orphan")


class ExerciseSubmission(Base):
    __tablename__ = "exercise_submissions"
    __table_args__ = (UniqueConstraint("exercise_id", "user_id", name="uq_exercise_user"),)

    id = Column(Integer, primary_key=True)
    exercise_id = Column(Integer, ForeignKey("exercises.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    text_content = Column(Text, nullable=True)
    audio_data = deferred(Column(LargeBinary, nullable=True))
    audio_mime = Column(String(60), nullable=True)
    submitted_at = Column(DateTime, default=utcnow, nullable=False)

    exercise = relationship("Exercise", back_populates="submissions")
    user = relationship("User")