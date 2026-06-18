#!/usr/bin/env bash
set -uo pipefail

# 一键拉取项目所有 Dockerfile 中使用的基础镜像
# 用法: ./scripts/pull-base-images.sh

images=(
  "node:22-alpine"
  "mcr.microsoft.com/playwright:v1.59.1-noble"
  "nginx:alpine"
)

failed=()
success=()

echo "=== 开始拉取基础镜像 (共 ${#images[@]} 个) ==="

for image in "${images[@]}"; do
  echo ""
  echo "--- docker pull $image ---"
  if docker pull "$image"; then
    success+=("$image")
  else
    echo "⚠ 拉取失败: $image"
    failed+=("$image")
  fi
done

echo ""
echo "=== 拉取结果 ==="
echo "成功: ${#success[@]}/${#images[@]}"
for img in "${success[@]}"; do
  echo "  ✓ $img"
done
if [ ${#failed[@]} -gt 0 ]; then
  echo "失败: ${#failed[@]}/${#images[@]}"
  for img in "${failed[@]}"; do
    echo "  ✗ $img"
  done
fi
