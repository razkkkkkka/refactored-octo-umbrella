#!/usr/bin/env bash
# Runs the Supabase CLI against Docker Hub, Supabase's other official image registry.
# Some networks, including our cloud build environment, block the CLI's default (public.ecr.aws).
set -euo pipefail
export SUPABASE_INTERNAL_IMAGE_REGISTRY="${SUPABASE_INTERNAL_IMAGE_REGISTRY:-docker.io}"
export SUPABASE_TELEMETRY_DISABLED="${SUPABASE_TELEMETRY_DISABLED:-1}"
exec supabase "$@"
