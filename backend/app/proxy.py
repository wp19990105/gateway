from fastapi import APIRouter, Request, HTTPException
from fastapi.responses import StreamingResponse, Response
from sqlalchemy.ext.asyncio import AsyncSession
from .database import async_session
from .crud_instance import InstanceCRUD
from .clickhouse_client import ch_manager
from .config import settings
import httpx
from datetime import datetime
import time
import json
import logging

logger = logging.getLogger(__name__)
router = APIRouter()

async def record_log(instance_id, upstream_name, method, path, request_body, response_body, 
                     status_code, latency_ms, client_ip, error_msg, request_headers, response_headers):
    log_data = {
        "timestamp": datetime.utcnow(),
        "instance_id": str(instance_id),
        "upstream_name": upstream_name,
        "method": method,
        "path": path,
        "request_body": request_body,
        "response_body": response_body,
        "status_code": status_code,
        "latency_ms": latency_ms,
        "client_ip": client_ip,
        "error_msg": error_msg,
        "request_headers": json.dumps(dict(request_headers)) if isinstance(request_headers, dict) else request_headers,
        "response_headers": json.dumps(dict(response_headers)) if isinstance(response_headers, dict) else response_headers
    }
    await ch_manager.insert_log(log_data)

@router.api_route("/{instance_id}/{remaining_path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"])
async def proxy_request(instance_id: str, remaining_path: str, request: Request):
    start_time = time.time()
    
    # 数据库会话
    async with async_session() as db:
        instance = await InstanceCRUD.get_by_path_prefix(db, instance_id)
    
    if not instance or not instance.enabled:
        error_msg = "Instance not found or disabled"
        # 记录错误日志
        await record_log(
            instance_id=instance_id,
            upstream_name="",
            method=request.method,
            path=str(request.url),
            request_body="",
            response_body="",
            status_code=502,
            latency_ms=int((time.time() - start_time) * 1000),
            client_ip=request.client.host if request.client else "",
            error_msg=error_msg,
            request_headers=dict(request.headers),
            response_headers={}
        )
        raise HTTPException(status_code=502, detail=error_msg)
    
    upstream = instance.upstream
    base_url = upstream.base_url.rstrip('/')
    target_url = f"{base_url}/{remaining_path.lstrip('/')}"
    if request.url.query:
        target_url += f"?{request.url.query}"
    
    # 构建转发请求头
    headers = dict(request.headers)
    headers.pop("host", None)
    
    # 处理 Authorization
    if instance.auth_mode == "fixed":
        headers["authorization"] = f"Bearer {upstream.api_key}"
    # passthrough 则保留原 Authorization
    
    # 获取客户端请求体
    request_body = b""
    if request.method in ["POST", "PUT", "PATCH"]:
        request_body = await request.body()
    
    request_body_str = ""
    if request_body:
        try:
            request_body_str = request_body.decode("utf-8")
        except:
            request_body_str = str(request_body)
    
    # 记录请求头
    req_headers_dict = dict(headers)
    
    # 发起请求
    response = None
    error_msg = ""
    response_status = 0
    response_headers = {}
    response_body_str = ""
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            # 判断是否为流式请求
            stream_request = "text/event-stream" in request.headers.get("accept", "")
            
            response = await client.request(
                method=request.method,
                url=target_url,
                headers=headers,
                content=request_body,
                follow_redirects=False
            )
            
            response_status = response.status_code
            response_headers = dict(response.headers)
            
            if "text/event-stream" in response.headers.get("content-type", ""):
                # 流式响应
                collected_chunks = []
                async def stream_generator():
                    async for chunk in response.aiter_bytes():
                        collected_chunks.append(chunk)
                        yield chunk
                
                # 返回流式响应并收集数据
                async def inner():
                    async for chunk in stream_generator():
                        yield chunk
                
                streaming_response = StreamingResponse(
                    inner(),
                    status_code=response_status,
                    headers={k: v for k, v in response_headers.items() if k.lower() not in ("content-encoding", "transfer-encoding")},
                    media_type=response_headers.get("content-type")
                )
                
                # 后台记录日志
                latency_ms = int((time.time() - start_time) * 1000)
                # 延迟收集响应体（实际已在上方收集，需等待流完成）
                # 这里简化：流式响应由后台任务记录，但记录完整body需等流结束。
                # 作为实现，在stream完成后异步记录。
                # 为简化，直接在生成器内记录，但会影响响应。采用后台任务：
                # 我们将在 StreamingResponse 结束后记录，但无法获取body。
                # 因此重构：直接读取全部chunk，然后一次性返回并记录。
                # 放弃真实流式传输，收集完整后再返回（文档要求记录完整chunk）
                # 改用先收集后返回。
                pass
            
            # 非流式响应
            response_body = response.content
            if response_body:
                try:
                    response_body_str = response_body.decode("utf-8")
                except:
                    response_body_str = str(response_body)
            
            latency_ms = int((time.time() - start_time) * 1000)
            
            # 记录日志
            await record_log(
                instance_id=instance_id,
                upstream_name=upstream.name,
                method=request.method,
                path=str(request.url),
                request_body=request_body_str,
                response_body=response_body_str,
                status_code=response_status,
                latency_ms=latency_ms,
                client_ip=request.client.host if request.client else "",
                error_msg="",
                request_headers=req_headers_dict,
                response_headers=response_headers
            )
            
            return Response(
                content=response_body,
                status_code=response_status,
                headers={k: v for k, v in response_headers.items() if k.lower() not in ("content-encoding", "transfer-encoding")},
                media_type=response_headers.get("content-type")
            )
            
    except Exception as e:
        error_msg = str(e)
        response_status = 502
        latency_ms = int((time.time() - start_time) * 1000)
        await record_log(
            instance_id=instance_id,
            upstream_name=upstream.name,
            method=request.method,
            path=str(request.url),
            request_body=request_body_str,
            response_body="",
            status_code=response_status,
            latency_ms=latency_ms,
            client_ip=request.client.host if request.client else "",
            error_msg=error_msg,
            request_headers=req_headers_dict,
            response_headers={}
        )
        raise HTTPException(status_code=502, detail=error_msg)