from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
import uuid

class UpstreamCreate(BaseModel):
    name: str
    protocol: str = Field(pattern="^(openai|anthropic)$")
    base_url: str
    api_key: str

class UpstreamUpdate(BaseModel):
    name: Optional[str] = None
    protocol: Optional[str] = Field(None, pattern="^(openai|anthropic)$")
    base_url: Optional[str] = None
    api_key: Optional[str] = None

class UpstreamResponse(BaseModel):
    id: uuid.UUID
    name: str
    protocol: str
    base_url: str
    api_key: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    model_config = {"from_attributes": True}

class InstanceCreate(BaseModel):
    name: str
    upstream_id: uuid.UUID
    auth_mode: str = Field(pattern="^(fixed|passthrough)$")

class InstanceUpdate(BaseModel):
    name: Optional[str] = None
    upstream_id: Optional[uuid.UUID] = None
    auth_mode: Optional[str] = Field(None, pattern="^(fixed|passthrough)$")
    enabled: Optional[bool] = None

class InstanceResponse(BaseModel):
    id: uuid.UUID
    name: str
    upstream_id: uuid.UUID
    auth_mode: str
    enabled: bool
    path_prefix: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    model_config = {"from_attributes": True}
    
class LogEntry(BaseModel):
    timestamp: datetime
    instance_id: str
    upstream_name: str
    method: str
    path: str
    request_body: str
    response_body: str
    status_code: int
    latency_ms: int
    client_ip: str
    error_msg: str
    request_headers: str
    response_headers: str

class LogQueryParams(BaseModel):
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    status_code: Optional[int] = None
    instance_id: Optional[str] = None
    path_search: Optional[str] = None
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)