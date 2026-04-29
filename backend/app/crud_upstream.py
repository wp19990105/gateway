from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from .models import UpstreamLLM
from .schemas import UpstreamCreate, UpstreamUpdate
import uuid

class UpstreamCRUD:
    @staticmethod
    async def create(db: AsyncSession, data: UpstreamCreate) -> UpstreamLLM:
        upstream = UpstreamLLM(**data.model_dump())
        db.add(upstream)
        await db.commit()
        await db.refresh(upstream)
        return upstream
    
    @staticmethod
    async def get_all(db: AsyncSession) -> list[UpstreamLLM]:
        result = await db.execute(select(UpstreamLLM).order_by(UpstreamLLM.created_at.desc()))
        return result.scalars().all()
    
    @staticmethod
    async def get_by_id(db: AsyncSession, id: uuid.UUID) -> UpstreamLLM:
        result = await db.execute(select(UpstreamLLM).where(UpstreamLLM.id == id))
        return result.scalar_one_or_none()
    
    @staticmethod
    async def update(db: AsyncSession, id: uuid.UUID, data: UpstreamUpdate) -> UpstreamLLM:
        upstream = await UpstreamCRUD.get_by_id(db, id)
        if not upstream:
            return None
        update_data = data.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(upstream, key, value)
        await db.commit()
        await db.refresh(upstream)
        return upstream
    
    @staticmethod
    async def delete(db: AsyncSession, id: uuid.UUID) -> bool:
        upstream = await UpstreamCRUD.get_by_id(db, id)
        if not upstream:
            return False
        await db.delete(upstream)
        await db.commit()
        return True