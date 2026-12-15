#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

"$SCRIPT_DIR/../secrets/prepare_local_secret_set.sh" eli-coach-platform

for variable_name in STORE_ASSET_ROOT CLIENT_MEDIA_ROOT CLIENT_RESOURCE_ROOT EXERCISE_VIDEO_ROOT RECIPE_PHOTO_ROOT; do
  "$SCRIPT_DIR/prepare_local_directory_from_env.sh" "$variable_name"
done
