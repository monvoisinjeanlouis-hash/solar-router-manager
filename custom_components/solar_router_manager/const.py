"""Constants of Solar Router Manager."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path
from typing import Final

DOMAIN: Final = "solar_router_manager"
VERSION: Final = "0.2.0"

CONF_ROUTER_TYPE: Final = "router_type"
CONF_SHOW_PANEL: Final = "show_panel"
CONF_MODE: Final = "mode"
CONF_CREATE_SENSORS: Final = "create_sensors"
ROUTER_F1ATB: Final = "f1atb"

# Where the live data comes from. The configuration is always read over HTTP (/ParaFixe),
# at start-up, every CONFIG_REFRESH and from the panel's refresh button.
MODE_HTTP: Final = "http"  # polling of the router's web server
MODE_MQTT: Final = "mqtt"  # the JSON the router publishes on MQTT: no request to the ESP32
MODES: Final = [MODE_HTTP, MODE_MQTT]

DEFAULT_PORT: Final = 80
DEFAULT_SCAN_INTERVAL: Final = 10  # seconds
MIN_SCAN_INTERVAL: Final = 5
CONFIG_REFRESH: Final = timedelta(minutes=30)
ESP32_REFRESH: Final = timedelta(minutes=5)  # HTTP mode only

FRONTEND_DIR: Final = Path(__file__).parent / "frontend"
FRONTEND_URL: Final = f"/{DOMAIN}_static"
FRONTEND_JS: Final = f"{FRONTEND_URL}/solar-router-manager.js?v={VERSION}"
PANEL_URL_PATH: Final = "solar-router"
PANEL_ELEMENT: Final = "solar-router-manager-panel"
