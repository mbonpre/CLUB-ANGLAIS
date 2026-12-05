from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict
from app.models.post import PostType


# Auteur public — sans email, même logique que pour les projets (endpoint public)
class AuthorPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str


class CommentCreate(BaseModel):
    text: str


class CommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    text: str
    created_at: datetime
    author: AuthorPublic


class PostBase(BaseModel):
    title: str
    content: str
    image_url: Optional[str] = None
    media_urls: List[str] = []
    post_type: PostType = PostType.COMMUNITY


class PostCreate(PostBase):
    pass


class PostResponse(PostBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    author_id: int
    created_at: datetime
    author: AuthorPublic
    likes_count: int = 0
    comments: List[CommentResponse] = []