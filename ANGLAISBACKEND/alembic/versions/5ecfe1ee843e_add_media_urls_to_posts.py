"""add media_urls to posts

Revision ID: 5ecfe1ee843e
Revises: e6014dde8444
Create Date: 2026-12-08 16:28:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '5ecfe1ee843e'
down_revision: Union[str, None] = 'e6014dde8444'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("posts", sa.Column("media_urls", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("posts", "media_urls")
