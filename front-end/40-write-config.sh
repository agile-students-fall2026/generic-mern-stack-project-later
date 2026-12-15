#!/bin/sh
set -eu

# Only browser-public values belong here. jq escapes quotes and newlines.
config=$(jq -cn '{
  apiBase: (env.VITE_API_URL // ""),
  googleMapsApiKey: (env.VITE_GOOGLE_MAPS_API_KEY // ""),
  googleMapId: (env.VITE_GOOGLE_MAP_ID // ""),
  mapTileUrl: (env.VITE_MAP_TILE_URL // ""),
  mapAttribution: (env.VITE_MAP_ATTRIBUTION // "")
}')
printf 'window.__RUNTIME_CONFIG__ = %s;\n' "$config" > /usr/share/nginx/html/config.js
