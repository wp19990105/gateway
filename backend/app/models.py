import uuid
from datetime import datetime
from sqlalchemy import String, Boolean, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .database import Base

class UpstreamLLM(Base):
    __tablename__ = "upstream_llm"
    
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String, nullable=False)
    protocol: Mapped[str] = mapped_column(String(20), nullable=False)  # openai / anthropic
    base_url: Mapped[str] = mapped_column(String, nullable=False)
    api_key: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)
    
    instances = relationship("GatewayInstance", back_populates="upstream", cascade="all, delete-orphan")

class GatewayInstance(Base):
    __tablename__ = "gateway_instance"
    
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String, nullable=False)
    upstream_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("upstream_llm.id", ondelete="CASCADE"))
    auth_mode: Mapped[str] = mapped_column(String(20), nullable=False)  # fixed / passthrough
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    path_prefix: Mapped[str] = mapped_column(String, unique=True, default=lambda: str(uuid.uuid4()))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)
    
    upstream = relationship("UpstreamLLM", back_populates="instances")
    
    __table_args__ = (
        UniqueConstraint("path_prefix"),
    )