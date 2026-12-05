from datetime import datetime
import enum
import json
from sqlalchemy import Column, DateTime, Enum, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from app.database import Base


class PostType(str, enum.Enum):
    OFFICIAL = "official"
    COMMUNITY = "community"


class Post(Base):
    __tablename__ = "posts"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    content = Column(String, nullable=False)
    image_url = Column(String, nullable=True)
    media_urls_json = Column("media_urls", Text, nullable=True)
    post_type = Column(Enum(PostType), default=PostType.COMMUNITY, nullable=False)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.now)

    author = relationship("User", back_populates="posts")
    likes = relationship("PostLike", back_populates="post", cascade="all, delete-orphan")
    comments = relationship(
        "PostComment",
        back_populates="post",
        cascade="all, delete-orphan",
        order_by="PostComment.created_at",
    )

    @property
    def likes_count(self):
        return len(self.likes)

    @property
    def media_urls(self):
        if self.media_urls_json:
            try:
                parsed = json.loads(self.media_urls_json)
                if isinstance(parsed, list):
                    return [u for u in parsed if isinstance(u, str) and u.strip()]
            except Exception:
                pass
        return [self.image_url] if self.image_url else []

    @media_urls.setter
    def media_urls(self, value):
        if not value:
            self.media_urls_json = json.dumps([])
            return
        cleaned = [u.strip() for u in value if isinstance(u, str) and u.strip()]
        self.media_urls_json = json.dumps(cleaned)
        if cleaned and not self.image_url:
            self.image_url = cleaned[0]


class PostLike(Base):
    __tablename__ = "post_likes"
    __table_args__ = (UniqueConstraint("post_id", "user_id", name="uq_post_like"),)

    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("posts.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.now)

    post = relationship("Post", back_populates="likes")


class PostComment(Base):
    __tablename__ = "post_comments"

    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("posts.id"), nullable=False)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    text = Column(String, nullable=False)
    likes_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.now)

    post = relationship("Post", back_populates="comments")
    author = relationship("User")