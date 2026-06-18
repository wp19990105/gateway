#!/usr/bin/env bash
set -uo pipefail

# 拉取项目所有基础镜像并推送到阿里云镜像仓库

REGISTRY="registry.cn-hangzhou.aliyuncs.com/lumina-gateway"

images=(
  "node:22-alpine"
  "mcr.microsoft.com/playwright:v1.59.1-noble"
  "nginx:alpine"
  "postgres:16-alpine"
  "clickhouse/clickhouse-server:26.3-alpine"
)

failed=()
success=()

echo "=== 拉取基础镜像并推送到 $REGISTRY ==="
echo ""

for image in "${images[@]}"; do
  echo "--- $image ---"

  # 1. 拉取原始镜像
  if ! docker pull "$image"; then
    echo "⚠ 拉取失败: $image"
    failed+=("$image")
    continue
  fi

  # 2. 生成目标镜像名（取原始镜像的最后一段名称 + tag）
  base_name="${image##*/}"
  target="$REGISTRY/$base_name"

  # 3. 打标签（不修改原镜像）
  docker tag "$image" "$target"

  # 4. 推送到阿里云
  if docker push "$target"; then
    success+=("$image -> $target")
  else
    echo "⚠ 推送失败: $target"
    failed+=("$image (推送)")
  fi
done

echo ""
echo "=== 结果汇总 ==="
echo "成功: ${#success[@]}/${#images[@]}"
for entry in "${success[@]}"; do
  echo "  ✓ $entry"
done
if [ ${#failed[@]} -gt 0 ]; then
  echo "失败: ${#failed[@]}/${#images[@]}"
  for entry in "${failed[@]}"; do
    echo "  ✗ $entry"
  done
  exit 1
fi
