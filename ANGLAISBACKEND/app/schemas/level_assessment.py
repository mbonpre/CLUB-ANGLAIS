from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

VALID_LEVELS = {"A1", "A2", "B1", "B2", "C1", "C2"}


class AuthorPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str


class SubmitAnswers(BaseModel):
    answers: Dict[int, int]


class AssessmentResult(BaseModel):
    id: int
    score: int
    total_questions: int
    suggested_level: str
    is_validated: bool
    final_level: Optional[str] = None


class PendingAssessmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user: AuthorPublic
    score: int
    total_questions: int
    suggested_level: str
    created_at: datetime


class ValidateAssessment(BaseModel):
    final_level: str

    @field_validator("final_level")
    @classmethod
    def normalize_and_validate_level(cls, v: str) -> str:
        val = (v or "").strip().upper()
        if val not in VALID_LEVELS:
            raise ValueError("Niveau invalide (A1 à C2 attendu).")
        return val


class QuestionPublic(BaseModel):
    id: int
    text: str
    options: List[str]


class QuestionAdmin(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    text: str
    options: List[str]
    correct_index: int = Field(..., ge=0, le=3)
    level: str
    is_active: bool
    section: Optional[str] = None


class QuestionCreate(BaseModel):
    text: str = Field(..., min_length=1)
    options: List[str] = Field(..., min_length=4, max_length=4)
    correct_index: int = Field(..., ge=0, le=3)
    level: str
    is_active: bool = True
    section: str

    @field_validator("level")
    @classmethod
    def validate_level(cls, v: str) -> str:
        val = (v or "").strip().upper()
        if val not in VALID_LEVELS:
            raise ValueError("Niveau invalide (A1 à C2 attendu).")
        return val


class QuestionUpdate(BaseModel):
    text: str = Field(..., min_length=1)
    options: List[str] = Field(..., min_length=4, max_length=4)
    correct_index: int = Field(..., ge=0, le=3)
    level: str
    is_active: bool
    section: str

    @field_validator("level")
    @classmethod
    def validate_level(cls, v: str) -> str:
        val = (v or "").strip().upper()
        if val not in VALID_LEVELS:
            raise ValueError("Niveau invalide (A1 à C2 attendu).")
        return val