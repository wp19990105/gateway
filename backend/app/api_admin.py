from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from .database import get_db
from .crud_upstream import UpstreamCRUD
from .crud_instance import InstanceCRUD
from .schemas import UpstreamCreate, UpstreamUpdate, UpstreamResponse, InstanceCreate, InstanceUpdate, InstanceResponse
from .clickhouse_client import ch_manager
from .schemas import LogQueryParams
import uuid

router = APIRouter(prefix="/api/admin", tags=["admin"])

# ---------- Upstream routes ----------
@router.post("/upstreams", response_model=UpstreamResponse, status_code=201)
async def create_upstream(data: UpstreamCreate, db: AsyncSession = Depends(get_db)):
    return await UpstreamCRUD.create(db, data)

@router.get("/upstreams", response_model=list[UpstreamResponse])
async def list_upstreams(db: AsyncSession = Depends(get_db)):
    return await UpstreamCRUD.get_all(db)

@router.get("/upstreams/{id}", response_model=UpstreamResponse)
async def get_upstream(id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    upstream = await UpstreamCRUD.get_by_id(db, id)
    if not upstream:
        raise HTTPException(status_code=404, detail="Upstream not found")
    return upstream

@router.put("/upstreams/{id}", response_model=UpstreamResponse)
async def update_upstream(id: uuid.UUID, data: UpstreamUpdate, db: AsyncSession = Depends(get_db)):
    upstream = await UpstreamCRUD.update(db, id, data)
    if not upstream:
        raise HTTPException(status_code=404, detail="Upstream not found")
    return upstream

@router.delete("/upstreams/{id}", status_code=204)
async def delete_upstream(id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    success = await UpstreamCRUD.delete(db, id)
    if not success:
        raise HTTPException(status_code=404, detail="Upstream not found")

# ---------- Instance routes ----------
@router.post("/instances", response_model=InstanceResponse, status_code=201)
async def create_instance(data: InstanceCreate, db: AsyncSession = Depends(get_db)):
    instance = await InstanceCRUD.create(db, data)
    return instance

@router.get("/instances", response_model=list[InstanceResponse])
async def list_instances(db: AsyncSession = Depends(get_db)):
    return await InstanceCRUD.get_all(db)

@router.get("/instances/{id}", response_model=InstanceResponse)
async def get_instance(id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    instance = await InstanceCRUD.get_by_id(db, id)
    if not instance:
        raise HTTPException(status_code=404, detail="Instance not found")
    return instance

@router.put("/instances/{id}", response_model=InstanceResponse)
async def update_instance(id: uuid.UUID, data: InstanceUpdate, db: AsyncSession = Depends(get_db)):
    instance = await InstanceCRUD.update(db, id, data)
    if not instance:
        raise HTTPException(status_code=404, detail="Instance not found")
    return instance

@router.delete("/instances/{id}", status_code=204)
async def delete_instance(id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    success = await InstanceCRUD.delete(db, id)
    if not success:
        raise HTTPException(status_code=404, detail="Instance not found")

# ---------- Log routes ----------
@router.get("/logs")
async def query_logs(
    start_time: str = None,
    end_time: str = None,
    status_code: int = None,
    instance_id: str = None,
    path_search: str = None,
    page: int = 1,
    page_size: int = 20
):
    from datetime import datetime
    params = LogQueryParams(
        start_time=datetime.fromisoformat(start_time) if start_time else None,
        end_time=datetime.fromisoformat(end_time) if end_time else None,
        status_code=status_code,
        instance_id=instance_id,
        path_search=path_search,
        page=page,
        page_size=page_size
    )
    return await ch_manager.query_logs(params)