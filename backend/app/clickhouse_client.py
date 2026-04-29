from aiochclient import ChClient
from aiohttp import ClientSession
from .config import settings
import logging
from datetime import datetime

logger = logging.getLogger(__name__)

class ClickHouseManager:
    def __init__(self):
        self.session: ClientSession = None
        self.client: ChClient = None
        
    async def connect(self):
        # 避免重复创建 session
        if self.session and not self.session.closed:
            return
        self.session = ClientSession()
        dsn = f"http://{settings.clickhouse_user}:{settings.clickhouse_password}@{settings.clickhouse_host}:{settings.clickhouse_port}?database={settings.clickhouse_db}"
        self.client = ChClient(self.session, url=dsn)
        await self.create_database()
        await self.create_table()

    async def create_database(self):
        try:
            await self.client.execute(f"CREATE DATABASE IF NOT EXISTS {settings.clickhouse_db}")
        except Exception as e:
            logger.warning(f"Could not create database (might already exist): {e}")
    
    async def close(self):
        if self.session and not self.session.closed:
            await self.session.close()
    
    async def create_table(self):
        await self.client.execute("""
            CREATE TABLE IF NOT EXISTS request_log (
                timestamp DateTime64(3),
                instance_id String,
                upstream_name String,
                method String,
                path String,
                request_body String,
                response_body String,
                status_code UInt16,
                latency_ms UInt32,
                client_ip String,
                error_msg String,
                request_headers String,
                response_headers String
            ) ENGINE = MergeTree()
            ORDER BY (timestamp, instance_id)
        """)

    # 【修复版】严格按字段参数插入，时间格式化
    async def insert_log(self, log_data: dict):
        try:
            # 关键：统一格式化 DateTime64(3) 时间
            ts = log_data.get("timestamp")
            if isinstance(ts, (int, float)):
                # 如果传入的是13位毫秒时间戳，转标准格式
                dt = datetime.fromtimestamp(ts / 1000)
                ts_formatted = dt.strftime("%Y-%m-%d %H:%M:%S.%f")[:-3]
            elif isinstance(ts, datetime):
                ts_formatted = ts.strftime("%Y-%m-%d %H:%M:%S.%f")[:-3]
            else:
                ts_formatted = ts

            # 按表字段顺序参数化插入，杜绝顺序/类型错乱
            await self.client.execute(
                """
                INSERT INTO request_log 
                (timestamp, instance_id, upstream_name, method, path, 
                 request_body, response_body, status_code, latency_ms, 
                 client_ip, error_msg, request_headers, response_headers)
                VALUES
                """,
                (
                    ts_formatted,
                    log_data.get("instance_id", ""),
                    log_data.get("upstream_name", ""),
                    log_data.get("method", ""),
                    log_data.get("path", ""),
                    log_data.get("request_body", ""),
                    log_data.get("response_body", ""),
                    log_data.get("status_code", 0),
                    log_data.get("latency_ms", 0),
                    log_data.get("client_ip", ""),
                    log_data.get("error_msg", ""),
                    log_data.get("request_headers", ""),
                    log_data.get("response_headers", ""),
                )
            )
        except Exception as e:
            logger.error(f"Failed to insert log to ClickHouse: {e}", exc_info=True)

    async def query_logs(self, params):
        conditions = []
        values = {}
        if params.start_time:
            conditions.append("timestamp >= {start_time:DateTime64(3)}")
            values["start_time"] = params.start_time
        if params.end_time:
            conditions.append("timestamp <= {end_time:DateTime64(3)}")
            values["end_time"] = params.end_time
        if params.status_code is not None:
            conditions.append("status_code = {status_code:UInt16}")
            values["status_code"] = params.status_code
        if params.instance_id:
            conditions.append("instance_id = {instance_id:String}")
            values["instance_id"] = params.instance_id
        if params.path_search:
            conditions.append("path LIKE {path_search:String}")
            values["path_search"] = f"%{params.path_search}%"
        
        where_clause = " AND ".join(conditions) if conditions else "1=1"
        
        count_query = f"SELECT count() FROM request_log WHERE {where_clause}"
        total = await self.client.fetchval(count_query, values)
        
        offset = (params.page - 1) * params.page_size
        data_query = f"""
            SELECT * FROM request_log 
            WHERE {where_clause}
            ORDER BY timestamp DESC
            LIMIT {params.page_size} OFFSET {offset}
        """
        rows = await self.client.fetch(data_query, values)
        
        return {
            "items": [dict(row) for row in rows],
            "total": total,
            "page": params.page,
            "page_size": params.page_size
        }

ch_manager = ClickHouseManager()