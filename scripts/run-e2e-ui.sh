#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
COMPOSE_BASE="$PROJECT_DIR/docker-compose.e2e.yml"
COMPOSE_LOCAL="$PROJECT_DIR/docker-compose.e2e.local.yml"
E2E_DIR="$PROJECT_DIR/e2e"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

cleanup() {
  echo ""
  echo ""
  echo -e "${YELLOW}════════════════════════════════════════${NC}"
  echo -e "${YELLOW}  是否清理 Docker E2E 环境？${NC}"
  echo -e "${YELLOW}════════════════════════════════════════${NC}"
  echo ""
  read -r -t 10 -p "  清理并停止所有服务？[y/N] " answer || answer="n"
  case "$answer" in
    [yY]|[yY][eE][sS])
      echo ""
      echo -e "${YELLOW}正在停止并清理 Docker 环境...${NC}"
      docker compose -f "$COMPOSE_BASE" -f "$COMPOSE_LOCAL" down -v 2>/dev/null || true
      echo -e "${GREEN}已清理。${NC}"
      ;;
    *)
      echo ""
      echo -e "${CYAN}服务保持运行，可稍后手动清理:${NC}"
      echo -e "  docker compose -f docker-compose.e2e.yml -f docker-compose.e2e.local.yml down -v"
      ;;
  esac
  exit 0
}

trap cleanup INT TERM

# ── 依赖检查 ──────────────────────────────────────────────────────

for cmd in docker node; do
  if ! command -v "$cmd" &>/dev/null; then
    echo -e "${RED}错误: 未找到 $cmd 命令${NC}"
    exit 1
  fi
done

if [ ! -d "$E2E_DIR/node_modules" ]; then
  echo -e "${YELLOW}正在安装 e2e 依赖...${NC}"
  (cd "$E2E_DIR" && pnpm install)
  echo -e "  ${GREEN}✓${NC} 依赖安装完成"
fi

if ! npx playwright --version &>/dev/null 2>&1; then
  echo -e "${RED}错误: playwright 未安装，请先在 e2e/ 目录下执行 pnpm install${NC}"
  exit 1
fi

echo -e "${YELLOW}正在检查 Playwright Chromium 浏览器...${NC}"
npx playwright install chromium 2>/dev/null || true
echo -e "  ${GREEN}✓${NC} Chromium 就绪"

# ── 主流程 ────────────────────────────────────────────────────────

echo -e "${CYAN}========================================${NC}"
echo -e "${CYAN}  E2E Playwright 宿主机调试模式${NC}"
echo -e "${CYAN}========================================${NC}"

# 1. 检查是否有旧环境在运行
echo ""
echo -e "${YELLOW}步骤 1/3: 检查端口占用...${NC}"
IN_USE=""
for port in 8000 8080 8090 5434 8125; do
  if ss -tlnp 2>/dev/null | grep -q ":${port} " || netstat -tlnp 2>/dev/null | grep -q ":${port} "; then
    IN_USE="$IN_USE $port"
  fi
done
REUSE_EXISTING=false
if [ -n "$IN_USE" ]; then
  echo -e "  ${YELLOW}以下端口已被占用:${IN_USE}${NC}"
  # 检查是否是健康的 E2E 服务
  BACKEND_OK=false
  FRONTEND_OK=false
  MOCK_OK=false
  if curl -sf "http://127.0.0.1:8000/health" >/dev/null 2>&1; then BACKEND_OK=true; fi
  if curl -sf "http://127.0.0.1:8080" >/dev/null 2>&1; then FRONTEND_OK=true; fi
  if curl -sf "http://127.0.0.1:8090/__control/health" >/dev/null 2>&1; then MOCK_OK=true; fi

  if $BACKEND_OK && $FRONTEND_OK && $MOCK_OK; then
    echo -e "  ${GREEN}✓${NC} 检测到健康的 E2E 服务已在运行"
    echo -n "  复用已有服务（跳过构建启动）？[Y/n] "
    read -r answer
    case "$answer" in
      [nN]|[nN][oO])
        docker compose -f "$COMPOSE_BASE" -f "$COMPOSE_LOCAL" down -v 2>/dev/null || true
        echo -e "  ${GREEN}✓${NC} 旧环境已清理，将重新构建"
        ;;
      *)
        REUSE_EXISTING=true
        echo -e "  ${GREEN}✓${NC} 将复用已有服务"
        ;;
    esac
  else
    echo -e "  ${YELLOW}端口被占用但服务不完整 (backend=$BACKEND_OK frontend=$FRONTEND_OK mock=$MOCK_OK)${NC}"
    echo -n "  是否停止并清理这些旧服务？[Y/n] "
    read -r answer
    case "$answer" in
      [nN]|[nN][oO])
        echo -e "  ${RED}端口冲突，无法继续。请手动释放端口后重试。${NC}"
        exit 1
        ;;
      *)
        docker compose -f "$COMPOSE_BASE" -f "$COMPOSE_LOCAL" down -v 2>/dev/null || true
        echo -e "  ${GREEN}✓${NC} 旧环境已清理"
        ;;
    esac
  fi
else
  echo -e "  ${GREEN}✓${NC} 端口正常"
fi

# 2. 启动后端服务（不含 playwright）
echo ""
if $REUSE_EXISTING; then
  echo -e "${YELLOW}步骤 2/3: 跳过构建启动（复用已有服务）${NC}"
  echo -e "  ${GREEN}✓${NC} 已有服务继续使用"
else
  echo -e "${YELLOW}步骤 2/3: 构建并启动后端服务...${NC}"
  docker compose -f "$COMPOSE_BASE" -f "$COMPOSE_LOCAL" up -d --build \
    test-postgres test-clickhouse mock-upstream backend frontend
  echo -e "  ${GREEN}✓${NC} 后端服务已启动"
fi

# 3. 等待服务就绪
echo ""
if $REUSE_EXISTING; then
  echo -e "${YELLOW}步骤 3/3: 跳过就绪等待（已有服务）${NC}"
else
  echo -e "${YELLOW}步骤 3/3: 等待服务就绪...${NC}"

# 等待 backend
echo -n "  等待 backend:8000 ..."
for i in $(seq 1 60); do
  if curl -sf "http://127.0.0.1:8000/health" >/dev/null 2>&1; then
    echo -e " ${GREEN}✓${NC}"
    break
  fi
  if [ "$i" = "60" ]; then
    echo -e " ${RED}✗${NC} 超时"
    echo ""
    echo -e "${YELLOW}Backend 日志:${NC}"
    docker compose -f "$COMPOSE_BASE" -f "$COMPOSE_LOCAL" logs --tail=20 backend
    cleanup
  fi
  sleep 1
done

# 等待 mock-upstream
echo -n "  等待 mock-upstream:8090 ..."
for i in $(seq 1 30); do
  if curl -sf "http://127.0.0.1:8090/__control/health" >/dev/null 2>&1; then
    echo -e " ${GREEN}✓${NC}"
    break
  fi
  if [ "$i" = "30" ]; then
    echo -e " ${RED}✗${NC} 超时"
    echo ""
    echo -e "${YELLOW}Mock upstream 日志:${NC}"
    docker compose -f "$COMPOSE_BASE" -f "$COMPOSE_LOCAL" logs --tail=20 mock-upstream
    cleanup
  fi
  sleep 1
done

# 等待 frontend
echo -n "  等待 frontend:8080 ..."
for i in $(seq 1 30); do
  if curl -sf "http://127.0.0.1:8080" >/dev/null 2>&1; then
    echo -e " ${GREEN}✓${NC}"
    break
  fi
  if [ "$i" = "30" ]; then
    echo -e " ${RED}✗${NC} 超时"
    echo ""
    echo -e "${YELLOW}Frontend 日志:${NC}"
    docker compose -f "$COMPOSE_BASE" -f "$COMPOSE_LOCAL" logs --tail=20 frontend
    cleanup
  fi
  sleep 1
done

fi

# ── 启动 Playwright ───────────────────────────────────────────────

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  启动 Playwright UI${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo -e "  测试操作面板将在浏览器中自动打开"
echo -e "  在此选择测试文件、勾选用例、点击 Run 即可运行"
echo -e "  浏览器窗口会直接展示被测页面操作过程（--headed）"
echo ""
echo -e "  服务端口映射:"
echo -e "    backend:       ${CYAN}http://localhost:8000${NC}"
echo -e "    frontend:      ${CYAN}http://localhost:8080${NC}"
echo -e "    mock-upstream: ${CYAN}http://localhost:8090${NC}"
echo -e "    postgres:      ${CYAN}localhost:5434${NC}"
echo -e "    clickhouse:    ${CYAN}localhost:8125${NC}"
echo ""
echo -e "${YELLOW}  按 Ctrl+C 停止并清理环境${NC}"
echo ""

# 导出环境变量供 Playwright 使用
export API_BASE_URL="http://localhost:8000"
export UI_BASE_URL="http://localhost:8080"
export MOCK_UPSTREAM_URL="http://localhost:8090"
export POSTGRES_HOST="localhost"
export POSTGRES_PORT="5434"
export CLICKHOUSE_HOST="localhost"
export CLICKHOUSE_PORT="8125"

# 诊断：验证测试发现
echo -e "${CYAN}正在扫描测试用例...${NC}"
TEST_COUNT=$(cd "$E2E_DIR" && \
  npx playwright test --config playwright.config.local.ts --list 2>&1 | grep -c '^  \[\(api\|ui\)\]' || true)
echo -e "  ${GREEN}✓${NC} 发现 ${TEST_COUNT} 个测试用例"
echo ""

# 启动 Playwright UI 模式（阻塞运行，按 Ctrl+C 停止）
cd "$E2E_DIR"
npx playwright test --config playwright.config.local.ts --ui --headed
