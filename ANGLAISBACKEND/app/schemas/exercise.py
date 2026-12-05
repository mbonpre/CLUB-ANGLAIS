from datetime import datetime, timezone
from typing import Annotated, List, Optional

from pydantic import BaseModel, PlainSerializer


def iso_utc(dt: datetime) -> str:
    """Toujours renvoyer une date ISO avec 'Z' (UTC), que la date soit naïve ou non."""
    if dt.tzinfo is None:
        return dt.isoformat(timespec="seconds") + "Z"
    return dt.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


UTCDateTime = Annotated[datetime, PlainSerializer(iso_utc, return_type=str, when_used="json")]


class ExerciseCreate(BaseModel):
    title: str
    instructions: str
    response_type: str          # "text" ou "audio"
    deadline: datetime          # ISO 8601 avec fuseau (ex. 2026-12-10T17:00:00.000Z)
    section: Optional[str] = None  # utilisé seulement par un Super Admin


class TextSubmission(BaseModel):
    text: str


class ExerciseForMember(BaseModel):
    id: int
    title: str
    instructions: str
    response_type: str
    section: str
    deadline: UTCDateTime
    created_at: UTCDateTime
    is_open: bool
    submitted: bool
    submitted_at: Optional[UTCDateTime] = None
    my_text: Optional[str] = None
    has_audio: bool = False


class ExerciseAdminItem(BaseModel):
    id: int
    title: str
    instructions: str
    response_type: str
    section: str
    deadline: UTCDateTime
    created_at: UTCDateTime
    created_by_name: Optional[str] = None
    is_open: bool
    submitted_count: int
    expected_count: int


class SubmissionAdmin(BaseModel):
    id: int
    user_id: int
    full_name: str
    email: str
    text_content: Optional[str] = None
    has_audio: bool
    submitted_at: UTCDateTime


class MissingMember(BaseModel):
    user_id: int
    full_name: str
    email: str


class ExerciseAdminDetail(BaseModel):
    exercise: ExerciseAdminItem
    submissions: List[SubmissionAdmin]
    missing: List[MissingMember]