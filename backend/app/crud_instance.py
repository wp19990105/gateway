from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from .models import GatewayInstance, UpstreamLLM
from .schemas import InstanceCreate, InstanceUpdate
import uuid

class InstanceCRUD:
    @staticmethod
    async def create(db: AsyncSession, data: InstanceCreate) -> GatewayInstance:
        instance = GatewayInstance(**data.model_dump())
        db.add(instance)
        await db.commit()
        await db.refresh(instance)
        return instance
    
    @staticmethod
    async def get_all(db: AsyncSession) -> list[GatewayInstance]:
        result = await db.execute(
            select(GatewayInstance).order_by(GatewayInstance.created_at.desc())
        )
        return result.scalars().all()
    
    @staticmethod
    async def get_by_id(db: AsyncSession, id: uuid.UUID) -> GatewayInstance:
        result = await db.execute(select(GatewayInstance).where(GatewayInstance.id == id))
        return result.scalar_one_or_none()
    
    @staticmethod
    async def get_by_path_prefix(db: AsyncSession, path_prefix: str) -> GatewayInstance:
        result = await db.execute(
            select(GatewayInstance, UpstreamLLM)
            .join(UpstreamLLM)
            .where(GatewayInstance.path_prefix == path_prefix)
        )
        row = result.first()
        if row:
            instance, upstream = row
            instance.upstream = upstream
            return instance
        return None
    
    @staticmethod
    async def update(db: AsyncSession, id: uuid.UUID, data: InstanceUpdate) -> GatewayInstance:
        instance = await InstanceCRUD.get_by_id(db, id)
        if not instance:
            return None
        update_data = data.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(instance, key, value)
        await db.commit()
        await db.refresh(instance)
        return instance
    
    @staticmethod
    async def delete(db: AsyncSession, id: uuid.UUID) -> bool:
        instance = await InstanceCRUD.get_by_id(db, id)
        if not instance:
            return False
        await db.delete(instance)
        await db.commit()
        return True