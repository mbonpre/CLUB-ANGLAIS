"""ajout exercices

Revision ID: 4b6c6ae79eac
Revises: 2b166de4f4c4
Create Date: 2026-12-05 13:39:41.547609

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '4b6c6ae79eac'
down_revision: Union[str, Sequence[str], None] = '2b166de4f4c4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
