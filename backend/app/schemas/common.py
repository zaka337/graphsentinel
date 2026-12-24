from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel

# OrientDB returns UTC without an offset; add it so browsers convert correctly.
UtcDatetime = Annotated[datetime, AfterValidator(lambda v: v if v.tzinfo else v.replace(tzinfo=UTC))]


class Page[T](BaseModel):
    items: list[T]
    total: int
    page: int
    pageSize: int
