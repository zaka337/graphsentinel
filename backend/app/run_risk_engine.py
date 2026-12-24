"""Run the risk engine once from the command line: python -m app.run_risk_engine"""

import asyncio
import json

from app.core.config import get_settings
from app.database.client import OrientDB
from app.engines.risk.engine import RiskEngine


async def main() -> None:
    db = OrientDB(get_settings())
    try:
        print(json.dumps(await RiskEngine(db).run("system"), indent=2))
    finally:
        await db.close()


if __name__ == "__main__":
    asyncio.run(main())
