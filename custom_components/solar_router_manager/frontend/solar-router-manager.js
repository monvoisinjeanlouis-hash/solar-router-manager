// Solar Router Manager — sidebar panel and Lovelace card for F1ATB solar routers.
// One vanilla script, no dependency: it only renders the snapshot pushed by the integration
// (websocket `solar_router_manager/subscribe`).
const SRM_VERSION = '0.1.1';

// Material Design Icons paths (Apache-2.0), inlined so the file has no dependency.
const SRM_ICONS = {
  'solar-power-variant': 'M3.33 16H11V13H4L3.33 16M13 16H20.67L20 13H13V16M21.11 18H13V22H22L21.11 18M2 22H11V18H2.89L2 22M11 8H13V11H11V8M15.76 7.21L17.18 5.79L19.3 7.91L17.89 9.33L15.76 7.21M4.71 7.91L6.83 5.79L8.24 7.21L6.12 9.33L4.71 7.91M3 2H6V4H3V2M18 2H21V4H18V2M12 7C14.76 7 17 4.76 17 2H7C7 4.76 9.24 7 12 7Z',
  'water-boiler': 'M8 2C6.89 2 6 2.89 6 4V16C6 17.11 6.89 18 8 18H9V20H6V22H9C10.11 22 11 21.11 11 20V18H13V20C13 21.11 13.89 22 15 22H18V20H15V18H16C17.11 18 18 17.11 18 16V4C18 2.89 17.11 2 16 2H8M12 4.97A2 2 0 0 1 14 6.97A2 2 0 0 1 12 8.97A2 2 0 0 1 10 6.97A2 2 0 0 1 12 4.97M10 14.5H14V16H10V14.5Z',
  'thermometer': 'M15 13V5A3 3 0 0 0 9 5V13A5 5 0 1 0 15 13M12 4A1 1 0 0 1 13 5V8H11V5A1 1 0 0 1 12 4Z',
  'cog-outline': 'M12,8A4,4 0 0,1 16,12A4,4 0 0,1 12,16A4,4 0 0,1 8,12A4,4 0 0,1 12,8M12,10A2,2 0 0,0 10,12A2,2 0 0,0 12,14A2,2 0 0,0 14,12A2,2 0 0,0 12,10M10,22C9.75,22 9.54,21.82 9.5,21.58L9.13,18.93C8.5,18.68 7.96,18.34 7.44,17.94L4.95,18.95C4.73,19.03 4.46,18.95 4.34,18.73L2.34,15.27C2.21,15.05 2.27,14.78 2.46,14.63L4.57,12.97L4.5,12L4.57,11L2.46,9.37C2.27,9.22 2.21,8.95 2.34,8.73L4.34,5.27C4.46,5.05 4.73,4.96 4.95,5.05L7.44,6.05C7.96,5.66 8.5,5.32 9.13,5.07L9.5,2.42C9.54,2.18 9.75,2 10,2H14C14.25,2 14.46,2.18 14.5,2.42L14.87,5.07C15.5,5.32 16.04,5.66 16.56,6.05L19.05,5.05C19.27,4.96 19.54,5.05 19.66,5.27L21.66,8.73C21.79,8.95 21.73,9.22 21.54,9.37L19.43,11L19.5,12L19.43,13L21.54,14.63C21.73,14.78 21.79,15.05 21.66,15.27L19.66,18.73C19.54,18.95 19.27,19.04 19.05,18.95L16.56,17.95C16.04,18.34 15.5,18.68 14.87,18.93L14.5,21.58C14.46,21.82 14.25,22 14,22H10M11.25,4L10.88,6.61C9.68,6.86 8.62,7.5 7.85,8.39L5.44,7.35L4.69,8.65L6.8,10.2C6.4,11.37 6.4,12.64 6.8,13.8L4.68,15.36L5.43,16.66L7.86,15.62C8.63,16.5 9.68,17.14 10.87,17.38L11.24,20H12.76L13.13,17.39C14.32,17.14 15.37,16.5 16.14,15.62L18.57,16.66L19.32,15.36L17.2,13.81C17.6,12.64 17.6,11.37 17.2,10.2L19.31,8.65L18.56,7.35L16.15,8.39C15.38,7.5 14.32,6.86 13.12,6.62L12.75,4H11.25Z',
  'refresh': 'M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z',
  'menu': 'M3,6H21V8H3V6M3,11H21V13H3V11M3,16H21V18H3V16Z',
  'flash-outline': 'M7,2H17L13.5,9H17L10,22V14H7V2M9,4V12H12V14.66L14,11H10.24L13.76,4H9Z',
  'transmission-tower': 'M8.28,5.45L6.5,4.55L7.76,2H16.23L17.5,4.55L15.72,5.44L15,4H9L8.28,5.45M18.62,8H14.09L13.3,5H10.7L9.91,8H5.38L4.1,10.55L5.89,11.44L6.62,10H17.38L18.1,11.45L19.89,10.56L18.62,8M17.77,22H15.7L15.46,21.1L12,15.9L8.53,21.1L8.3,22H6.23L9.12,11H11.19L10.83,12.35L12,14.1L13.16,12.35L12.81,11H14.88L17.77,22M11.4,15L10.5,13.65L9.32,18.13L11.4,15M14.68,18.12L13.5,13.64L12.6,15L14.68,18.12Z',
  'timer-sand': 'M6,2H18V8H18V8L14,12L18,16V16H18V22H6V16H6V16L10,12L6,8V8H6V2M16,16.5L12,12.5L8,16.5V20H16V16.5M12,11.5L16,7.5V4H8V7.5L12,11.5M10,6H14V6.75L12,8.75L10,6.75V6Z',
  'power-plug-outline': 'M16 7V3H14V7H10V3H8V7C7 7 6 8 6 9V14.5L9.5 18V21H14.5V18L18 14.5V9C18 8 17 7 16 7M16 13.67L13.09 16.59L12.67 17H11.33L10.92 16.59L8 13.67V9.09C8 9.06 8.06 9 8.09 9H15.92C15.95 9 16 9.06 16 9.09V13.67Z',
  'home-lightning-bolt-outline': 'M5 20V12H2L12 3L22 12H19V20H5M12 5.69L7 10.19V18H17V10.19L12 5.69M11.5 18V14H9L12.5 7V11H15L11.5 18Z',
  'information-outline': 'M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z',
  'gauge': 'M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12C20,14.4 19,16.5 17.3,18C15.9,16.7 14,16 12,16C10,16 8.2,16.7 6.7,18C5,16.5 4,14.4 4,12A8,8 0 0,1 12,4M14,5.89C13.62,5.9 13.26,6.15 13.1,6.54L11.81,9.77L11.71,10C11,10.13 10.41,10.6 10.14,11.26C9.73,12.29 10.23,13.45 11.26,13.86C12.29,14.27 13.45,13.77 13.86,12.74C14.12,12.08 14,11.32 13.57,10.76L13.67,10.5L14.96,7.29L14.97,7.26C15.17,6.75 14.92,6.17 14.41,5.96C14.28,5.91 14.15,5.89 14,5.89M10,6A1,1 0 0,0 9,7A1,1 0 0,0 10,8A1,1 0 0,0 11,7A1,1 0 0,0 10,6M7,9A1,1 0 0,0 6,10A1,1 0 0,0 7,11A1,1 0 0,0 8,10A1,1 0 0,0 7,9M17,9A1,1 0 0,0 16,10A1,1 0 0,0 17,11A1,1 0 0,0 18,10A1,1 0 0,0 17,9Z',
  'sync': 'M12,18A6,6 0 0,1 6,12C6,11 6.25,10.03 6.7,9.2L5.24,7.74C4.46,8.97 4,10.43 4,12A8,8 0 0,0 12,20V23L16,19L12,15M12,4V1L8,5L12,9V6A6,6 0 0,1 18,12C18,13 17.75,13.97 17.3,14.8L18.76,16.26C19.54,15.03 20,13.57 20,12A8,8 0 0,0 12,4Z',
  'history': 'M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3Z',
  'check': 'M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z',
  'close': 'M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z',
  'minus': 'M19,13H5V11H19V13Z',
  'alert-outline': 'M12,2L1,21H23M12,6L19.53,19H4.47M11,10V14H13V10M11,16V18H13V16',
  'solar-panel': 'M4,2H20A2,2 0 0,1 22,4V14A2,2 0 0,1 20,16H15V20H18V22H13V16H11V22H6V20H9V16H4A2,2 0 0,1 2,14V4A2,2 0 0,1 4,2M4,4V8H11V4H4M4,14H11V10H4V14M20,14V10H13V14H20M20,4H13V8H20V4Z',
  'calendar-month': 'M9,10V12H7V10H9M13,10V12H11V10H13M17,10V12H15V10H17M19,3A2,2 0 0,1 21,5V19A2,2 0 0,1 19,21H5C3.89,21 3,20.1 3,19V5A2,2 0 0,1 5,3H6V1H8V3H16V1H18V3H19M19,19V8H5V19H19M9,14V16H7V14H9M13,14V16H11V14H13M17,14V16H15V14H17Z',
};

// ── Colours and helpers ──────────────────────────────────────────────────────
const SRM_AMBER = '#BA7517';
const SRM_TEAL = '#1D9E75';
const SRM_BLUE = '#378ADD';
const SRM_RED = '#E24B4A';
const SRM_VIOLET = '#7F77DD';
const SRM_OK = 'var(--success-color, #43a047)';
const srmInk = (c) => `color-mix(in srgb, ${c} 75%, var(--primary-text-color))`;
const srmTint = (c) => `background:color-mix(in srgb, ${c} 18%, transparent);color:${c}`;
const srmSolid = (c) => `background:color-mix(in srgb, ${c} 24%, var(--card-background-color, #fff))`;
const srmPill = (c) => `background:color-mix(in srgb, ${c} 16%, transparent);color:${srmInk(c)}`;

// Colour of each period type on the 24 h timeline.
const SRM_PERIOD_COLOUR = {
  none: 'var(--disabled-text-color, #bdbdbd)',
  off: SRM_RED,
  on: SRM_AMBER,
  route: SRM_TEAL,
};

function srmEsc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
function srmIcon(name, size = 18) {
  const path = SRM_ICONS[name] || SRM_ICONS['information-outline'];
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${path}"/></svg>`;
}

// ── Strings ──────────────────────────────────────────────────────────────────
const SRM_I18N = {
  en: {
    router: 'Solar router', loading: 'Loading…', no_router: 'No solar router is configured. Add one in Settings → Devices & services.',
    unavailable: 'Router unreachable', tab_overview: 'Overview', tab_actions: 'Actions', tab_settings: 'Configuration',
    refresh: 'Read the configuration again', open_router: 'Open the router', actions_n: '{n} active action(s)',
    grid: 'Grid', importing: 'Importing', exporting: 'Exporting', import_today: 'Imported today', export_today: 'Exported today',
    second_probe: 'Second probe', temperatures: 'Temperatures', live_actions: 'Actions now', board: 'Board',
    uptime: 'Uptime', wifi: 'Wi-Fi', heap: 'Free memory', messages: 'Last messages', updated: 'Configuration read at {t}',
    opening: 'Opening', forced_on: 'Forced on · {m} min', forced_off: 'Forced off · {m} min', hours_eq: '{h} h at full power today',
    inactive: 'Inactive', schedule: 'Schedule over 24 h', output: 'Output', pid: 'Regulation',
    // modes
    mode_inactive: 'Inactive', mode_phase: 'Phase cutting', mode_on_off: 'On/Off', mode_multi: 'Multi-sine',
    mode_burst: 'Burst firing', mode_pwm: 'PWM', mode_half: 'Half-sine',
    kind_triac: 'Triac', kind_relay: 'Relay / SSR', kind_remote: 'Remote order', kind_pwm: 'PWM output',
    // periods
    type_none: 'No control', type_off: 'Off', type_on: 'On', type_route: 'Routing',
    on_opening: 'opening {v} %', on_below: 'on if Pw < {v} W', off_above: 'off if Pw > {v} W',
    threshold: 'threshold {v} W', max_opening: 'max {v} %', cond_temp: 'T° {name}', cond_action: 'if {name}',
    cond_hmin: 'opened ≥ {v}', cond_hmax: 'opened ≤ {v}', cond_ooff: 'on → off if ≤ {v} %', cond_oon: 'off → on if ≥ {v} %',
    tariff_hp: 'Peak', tariff_hc: 'Off-peak', tariff_tempo_blue: 'Tempo blue', tariff_tempo_white: 'Tempo white', tariff_tempo_red: 'Tempo red',
    // settings
    sec_router: 'Router', sec_measure: 'Measurement', sec_network: 'Network', sec_clock: 'Clock', sec_mqtt: 'MQTT',
    sec_hardware: 'Hardware', sec_temps: 'Temperature sensors',
    name: 'Name', firmware: 'Firmware', hostname: 'Host name', expert: 'Parameters', expert_on: 'Expert', expert_off: 'Standard',
    source: 'Source', external_ip: 'External ESP', house_probe: 'Home input data', second_name: 'Second probe data', inactive_actions: 'Inactive: {names}', reactivity: 'Reactivity',
    tempo: 'RTE Tempo colour', mode: 'Mode', ssid: 'Wi-Fi network', addressing: 'Addressing', dhcp: 'DHCP', fixed_ip: 'Fixed IP',
    gateway: 'Gateway', mask: 'Mask', dns: 'DNS', wifi_sleep: 'Wi-Fi sleep', partners: 'Partner routers',
    net_internet: 'Internet', net_local: 'Local network only', net_access_point: 'Isolated access point',
    clk_internet: 'Internet (NTP)', clk_linky: 'Linky', clk_internal: 'Internal', clk_mains_100hz: 'Mains 100 Hz (triac)',
    clk_mains_50hz: 'Mains 50 Hz', clk_external: 'External ESP', ntp: 'NTP server',
    broker: 'Broker', interval: 'Every', prefix: 'Discovery prefix', prefix_state: 'State prefix', device_name: 'Device name',
    subscribe: 'Subscribe', topic: 'Topic', triac: 'Triac', uxi: 'UxI input', serial: 'Serial port', display: 'Display',
    ds18b20: 'DS18B20', pwm: 'PWM frequency', temp_internal: 'Internal DS18B20', temp_external: 'External ESP DS18B20',
    temp_mqtt: 'MQTT', offset: 'offset', tariff: 'Tariff', day: 'd', yes: 'Yes', no: 'No', none: '—', disabled: 'Disabled',
    // card editor
    data_source: 'Live data', last_measure: 'Last measure',
    ed_router: 'Router', ed_sections: 'Sections', ed_live: 'Live values', ed_actions: 'Actions', ed_settings: 'Configuration summary',
  },
  fr: {
    router: 'Routeur solaire', loading: 'Chargement…', no_router: 'Aucun routeur solaire configuré. Ajoutez-en un dans Paramètres → Appareils et services.',
    unavailable: 'Routeur injoignable', tab_overview: 'Vue d’ensemble', tab_actions: 'Actions', tab_settings: 'Configuration',
    refresh: 'Relire la configuration', open_router: 'Ouvrir le routeur', actions_n: '{n} action(s) active(s)',
    grid: 'Réseau', importing: 'Soutirage', exporting: 'Injection', import_today: 'Soutiré aujourd’hui', export_today: 'Injecté aujourd’hui',
    second_probe: 'Seconde sonde', temperatures: 'Températures', live_actions: 'Actions en ce moment', board: 'Carte',
    uptime: 'En marche depuis', wifi: 'Wi-Fi', heap: 'Mémoire libre', messages: 'Derniers messages', updated: 'Configuration lue à {t}',
    opening: 'Ouverture', forced_on: 'Forcé On · {m} min', forced_off: 'Forcé Off · {m} min', hours_eq: '{h} h à pleine puissance aujourd’hui',
    inactive: 'Inactive', schedule: 'Planning sur 24 h', output: 'Sortie', pid: 'Régulation',
    mode_inactive: 'Inactif', mode_phase: 'Découpe sinus', mode_on_off: 'On/Off', mode_multi: 'Multi-sinus',
    mode_burst: 'Train de sinus', mode_pwm: 'PWM', mode_half: 'Demi-sinus',
    kind_triac: 'Triac', kind_relay: 'Relais / SSR', kind_remote: 'Ordre distant', kind_pwm: 'Sortie PWM',
    type_none: 'Pas de contrôle', type_off: 'Off', type_on: 'On', type_route: 'Routage',
    on_opening: 'ouverture {v} %', on_below: 'On si Pw < {v} W', off_above: 'Off si Pw > {v} W',
    threshold: 'seuil {v} W', max_opening: 'max {v} %', cond_temp: 'T° {name}', cond_action: 'si {name}',
    cond_hmin: 'ouverte ≥ {v}', cond_hmax: 'ouverte ≤ {v}', cond_ooff: 'On → Off si ≤ {v} %', cond_oon: 'Off → On si ≥ {v} %',
    tariff_hp: 'HP', tariff_hc: 'HC', tariff_tempo_blue: 'Tempo bleu', tariff_tempo_white: 'Tempo blanc', tariff_tempo_red: 'Tempo rouge',
    sec_router: 'Routeur', sec_measure: 'Mesure', sec_network: 'Réseau', sec_clock: 'Horloge', sec_mqtt: 'MQTT',
    sec_hardware: 'Matériel', sec_temps: 'Sondes de température',
    name: 'Nom', firmware: 'Firmware', hostname: 'Nom d’hôte', expert: 'Paramétrage', expert_on: 'Expert', expert_off: 'Standard',
    source: 'Source', external_ip: 'ESP externe', house_probe: 'Données entrée maison', second_name: 'Données seconde sonde', inactive_actions: 'Inactives : {names}', reactivity: 'Réactivité',
    tempo: 'Couleur Tempo RTE', mode: 'Mode', ssid: 'Réseau Wi-Fi', addressing: 'Adressage', dhcp: 'DHCP', fixed_ip: 'IP fixe',
    gateway: 'Passerelle', mask: 'Masque', dns: 'DNS', wifi_sleep: 'Veille Wi-Fi', partners: 'Routeurs partenaires',
    net_internet: 'Internet', net_local: 'Réseau local uniquement', net_access_point: 'Point isolé',
    clk_internet: 'Internet (NTP)', clk_linky: 'Linky', clk_internal: 'Interne', clk_mains_100hz: 'Secteur 100 Hz (triac)',
    clk_mains_50hz: 'Secteur 50 Hz', clk_external: 'ESP externe', ntp: 'Serveur NTP',
    broker: 'Broker', interval: 'Toutes les', prefix: 'Préfixe découverte', prefix_state: 'Préfixe état', device_name: 'Nom d’appareil',
    subscribe: 'Abonnement', topic: 'Topic', triac: 'Triac', uxi: 'Entrée UxI', serial: 'Port série', display: 'Affichage',
    ds18b20: 'DS18B20', pwm: 'Fréquence PWM', temp_internal: 'DS18B20 interne', temp_external: 'DS18B20 ESP externe',
    temp_mqtt: 'MQTT', offset: 'décalage', tariff: 'Tarif', day: 'j', yes: 'Oui', no: 'Non', none: '—', disabled: 'Désactivé',
    data_source: 'Données en direct', last_measure: 'Dernière mesure',
    ed_router: 'Routeur', ed_sections: 'Sections', ed_live: 'Valeurs en direct', ed_actions: 'Actions', ed_settings: 'Résumé de la configuration',
  },
};

function srmLang(hass) {
  const l = (hass?.locale?.language || hass?.language || 'en').split('-')[0];
  return SRM_I18N[l] ? l : 'en';
}
function srmT(hass, key, vars = {}) {
  const s = SRM_I18N[srmLang(hass)][key] ?? SRM_I18N.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}
function srmFmt(hass, v, digits = 0) {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  return Number(v).toLocaleString(hass?.locale?.language || undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits });
}
function srmPower(hass, w) {
  if (w == null) return '—';
  return Math.abs(w) >= 1000 ? `${srmFmt(hass, w / 1000, 2)} kW` : `${srmFmt(hass, w)} W`;
}
function srmEnergy(hass, wh) {
  if (wh == null) return '—';
  return Math.abs(wh) >= 1000 ? `${srmFmt(hass, wh / 1000, 2)} kWh` : `${srmFmt(hass, wh)} Wh`;
}
function srmDuration(hass, hours) {
  if (hours == null) return '—';
  const d = Math.floor(hours / 24);
  const h = Math.floor(hours % 24);
  const m = Math.round((hours * 60) % 60);
  return d > 0 ? `${d} ${srmT(hass, 'day')} ${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

// ── Shared rendering ─────────────────────────────────────────────────────────
const SRM_CSS = `
:host{display:block;color:var(--primary-text-color);font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
.ic{flex-shrink:0;display:block}
.banner{position:relative;overflow:hidden;background:var(--sky)}
.banner::before{content:'';position:absolute;left:0;right:0;bottom:0;height:6px;background:var(--ground);z-index:1}
.banner .scene{position:absolute;inset:0;width:100%;height:100%}
.banner .bar{position:relative;z-index:2;display:flex;align-items:center;gap:12px;height:90px;padding:0 14px}
.badge{width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.titles{min-width:0;flex:1}
.title{font-size:18px;font-weight:500;color:var(--txt);display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.sub{font-size:12px;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pill{font-size:11px;font-weight:400;padding:2px 8px;border-radius:10px;white-space:nowrap;display:inline-flex;align-items:center;gap:4px}
.round{width:32px;height:32px;border-radius:50%;border:0;background:var(--btn);color:var(--txt);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;text-decoration:none}
.round:focus-visible,.tab:focus-visible{outline:2px solid ${SRM_AMBER};outline-offset:2px}
select.pick{font:inherit;font-size:13px;border-radius:8px;border:1px solid var(--divider-color);background:var(--btn);color:var(--txt);padding:4px 8px}
.tabs{display:flex;gap:18px;padding:0 16px;border-bottom:1px solid var(--divider-color);background:var(--card-background-color);overflow-x:auto}
.tab{border:0;background:none;padding:11px 0;font:inherit;font-size:14px;color:var(--secondary-text-color);cursor:pointer;white-space:nowrap;border-bottom:2px solid transparent}
.tab.on{color:var(--primary-text-color);font-weight:500;border-bottom-color:${SRM_AMBER}}
.box{background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:12px;padding:12px 14px}
.box h3{margin:0 0 8px;font-size:15px;font-weight:500;display:flex;align-items:center;gap:8px}
.box h3 .aside{margin-left:auto;font-size:12px;font-weight:400;color:var(--secondary-text-color)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.tile{border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:2px;background:var(--secondary-background-color)}
.tile .k{font-size:12px;color:var(--secondary-text-color);display:flex;align-items:center;gap:6px}
.tile .v{font-size:22px;font-weight:500;line-height:1.2}
.tile .m{font-size:11px;color:var(--secondary-text-color)}
.hero{border-radius:12px;padding:12px 14px;display:flex;align-items:center;gap:12px}
.hero .v{font-size:26px;font-weight:600;line-height:1.1}
.hero .k{font-size:13px}
.hero .right{margin-left:auto;text-align:right}
dl{margin:0;display:grid;grid-template-columns:minmax(110px,auto) 1fr;gap:6px 12px;font-size:13px}
dt{color:var(--secondary-text-color)}
dd{margin:0;overflow-wrap:anywhere}
code{font-family:var(--code-font-family,monospace);font-size:12px;background:var(--secondary-background-color);padding:1px 5px;border-radius:5px}
.act{display:flex;flex-direction:column;gap:8px}
.act + .act{border-top:1px solid var(--divider-color);padding-top:12px;margin-top:4px}
.act-head{display:flex;align-items:center;gap:10px}
.act-head .badge{width:36px;height:36px}
.act-name{font-size:15px;font-weight:500}
.act-sub{font-size:12px;color:var(--secondary-text-color);display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.act-val{margin-left:auto;text-align:right;font-size:18px;font-weight:500;white-space:nowrap}
.meter{height:8px;border-radius:4px;background:var(--secondary-background-color);overflow:hidden}
.meter > span{display:block;height:100%;border-radius:4px;transition:width .4s}
.tl{position:relative;height:22px;border-radius:6px;overflow:hidden;display:flex;background:var(--secondary-background-color)}
.tl .seg{height:100%;box-sizing:border-box;border-right:1px solid var(--card-background-color);display:flex;align-items:center;justify-content:center;font-size:10px;color:#fff;overflow:hidden;white-space:nowrap}
.tl .seg.none{background:repeating-linear-gradient(135deg,transparent 0 4px,color-mix(in srgb,var(--secondary-text-color) 18%,transparent) 4px 8px)!important;color:var(--secondary-text-color)}
.tl .now{position:absolute;top:-2px;bottom:-2px;width:2px;background:var(--primary-text-color);border-radius:1px}
.ticks{display:flex;justify-content:space-between;font-size:10px;color:var(--secondary-text-color);margin-top:2px}
.periods{display:flex;flex-direction:column;gap:4px;font-size:12px}
.per{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.per .h{font-variant-numeric:tabular-nums;color:var(--secondary-text-color);min-width:92px}
.per .dot{width:9px;height:9px;border-radius:3px;display:inline-block;flex-shrink:0;align-self:center}
.legend{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;color:var(--secondary-text-color)}
.legend span{display:inline-flex;align-items:center;gap:4px}
.legend i{width:10px;height:10px;border-radius:3px;display:inline-block}
.muted{color:var(--secondary-text-color);font-size:12px}
.msgs{font-family:var(--code-font-family,monospace);font-size:11px;color:var(--secondary-text-color);display:flex;flex-direction:column;gap:2px;max-height:180px;overflow:auto}
.empty{padding:24px;text-align:center;color:var(--secondary-text-color)}
`;

function srmSky(dark) {
  return dark ? { sky: '#1C2740', ground: '#2E3A55', grass: '#3A5A3A' } : { sky: '#DCEBF7', ground: '#5DA03C', grass: '#7CC04F' };
}

// Header illustration: sun (or moon), a house with panels and the routed water heater, glowing when routing.
// ``shift`` moves the scene left, clear of the header's buttons.
function srmScene(dark, routing, shift = 0) {
  const s = srmSky(dark);
  let o = `<svg class="scene" viewBox="0 0 680 90" preserveAspectRatio="xMaxYMax meet" aria-hidden="true"><rect width="680" height="90" fill="${s.sky}"/>`;
  o += dark
    ? `<circle cx="540" cy="22" r="10" fill="#F1EFE8"/><circle cx="545" cy="19" r="9" fill="${s.sky}"/>`
    : `<circle cx="540" cy="22" r="12" fill="#F5C342"/><circle cx="540" cy="22" r="18" fill="#F5C342" opacity=".18"/>`;
  o += `<path d="M430 90 Q520 58 680 70 L680 90 Z" fill="${s.grass}" opacity=".55"/>`;
  o += `<g transform="translate(${-shift},0)">`;
  // house
  o += `<rect x="575" y="50" width="62" height="34" fill="${dark ? '#B9AE95' : '#F3E3C3'}"/>`;
  o += `<path d="M566 52 L606 24 L646 52 Z" fill="${dark ? '#8C4A35' : '#C9643F'}"/>`;
  o += `<path d="M588 44 L606 31 L624 44 Z" fill="${dark ? '#24407A' : '#2B4FA0'}"/>`;
  o += `<path d="M597 38 L615 38 M592 41.5 L620 41.5" stroke="#9DB7E8" stroke-width=".8"/>`;
  o += `<rect x="600" y="66" width="11" height="18" fill="${dark ? '#5A4030' : '#7A5236'}"/>`;
  o += `<rect x="583" y="58" width="10" height="8" fill="${dark ? '#F2D27A' : '#A9CBEA'}"/><rect x="619" y="58" width="10" height="8" fill="${dark ? '#F2D27A' : '#A9CBEA'}"/>`;
  // water heater
  o += `<rect x="650" y="50" width="18" height="34" rx="9" fill="${dark ? '#D7D7D7' : '#FFFFFF'}" stroke="#9E9E9E" stroke-width="1.2"/>`;
  o += `<rect x="654" y="${routing ? 60 : 72}" width="10" height="${routing ? 20 : 8}" rx="5" fill="${routing ? '#F08A3C' : '#BDBDBD'}"/>`;
  if (routing && !dark) o += `<path d="M560 30 Q 610 4 655 46" fill="none" stroke="#F5C342" stroke-width="2" stroke-dasharray="3 4" opacity=".9"/>`;
  return `${o}</g></svg>`;
}

function srmPeriodText(hass, a, p, cfg) {
  const t = (k, v) => srmT(hass, k, v);
  const bits = [];
  if (p.type === 'on') bits.push(t('on_opening', { v: p.on_opening }));
  if (p.type === 'route') {
    if (p.on_below_w != null) bits.push(t('on_below', { v: p.on_below_w }), t('off_above', { v: p.off_above_w }));
    else bits.push(t('threshold', { v: p.threshold_w }), t('max_opening', { v: p.max_opening }));
  }
  const c = p.conditions || {};
  if (c.temperature) {
    const s = (cfg.temperatures || []).find((x) => x.channel === c.temperature.channel);
    const name = s?.name || `#${c.temperature.channel}`;
    const range = [c.temperature.min != null ? `≥ ${c.temperature.min}°` : '', c.temperature.max != null ? `≤ ${c.temperature.max}°` : ''].filter(Boolean).join(' & ');
    bits.push(`${t('cond_temp', { name })} ${range}`);
  }
  if (c.action) {
    const other = (cfg.actions || []).find((x) => x.index === c.action.action);
    const parts = [];
    if (c.action.hours_min) parts.push(t('cond_hmin', { v: c.action.hours_min }));
    if (c.action.hours_max) parts.push(t('cond_hmax', { v: c.action.hours_max }));
    if (c.action.off_below) parts.push(t('cond_ooff', { v: c.action.off_below }));
    if (c.action.on_above) parts.push(t('cond_oon', { v: c.action.on_above }));
    bits.push(`${t('cond_action', { name: other?.title || `#${c.action.action}` })} ${parts.join(', ')}`);
  }
  if (c.tariffs) bits.push(c.tariffs.map((x) => t(`tariff_${x}`)).join(' / ') || '—');
  return bits.join(' · ');
}

function srmTimeline(hass, a, withLabels) {
  const now = new Date();
  const h = now.getHours() + now.getMinutes() / 60;
  const segs = (a.periods || []).map((p) => {
    const w = Math.max(0, p.end_h - p.start_h) / 24 * 100;
    const label = w > 9 && withLabels ? srmEsc(srmT(hass, `type_${p.type}`)) : '';
    return `<div class="seg ${p.type}" style="width:${w}%;background:${SRM_PERIOD_COLOUR[p.type]}" title="${srmEsc(`${p.start}–${p.end} · ${srmT(hass, `type_${p.type}`)}`)}">${label}</div>`;
  }).join('');
  return `<div class="tl">${segs}<div class="now" style="left:calc(${(h / 24) * 100}% - 1px)"></div></div>
    <div class="ticks"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>24h</span></div>`;
}

function srmLegend(hass) {
  return `<div class="legend">${['route', 'on', 'off', 'none'].map((k) => `<span><i style="background:${SRM_PERIOD_COLOUR[k]}"></i>${srmEsc(srmT(hass, `type_${k}`))}</span>`).join('')}</div>`;
}

function srmActionColour(a) {
  return a.kind === 'triac' ? SRM_AMBER : a.kind === 'remote' ? SRM_VIOLET : a.kind === 'pwm' ? SRM_BLUE : SRM_TEAL;
}
function srmActionIcon(a) {
  return a.kind === 'triac' ? 'water-boiler' : a.kind === 'remote' ? 'sync' : 'power-plug-outline';
}

// One action: header with live state, 24 h timeline, and (detailed) its periods and output.
function srmAction(hass, snap, a, detailed) {
  const cfg = snap.config;
  const st = snap.actions?.actions?.[a.index];
  const col = srmActionColour(a);
  const t = (k, v) => srmT(hass, k, v);
  const sub = [`${t(`kind_${a.kind}`)}`, t(`mode_${a.mode}`)];
  let pills = '';
  if (st?.forced > 0) pills += `<span class="pill" style="${srmPill(SRM_AMBER)}">${srmEsc(t('forced_on', { m: st.forced }))}</span>`;
  if (st?.forced < 0) pills += `<span class="pill" style="${srmPill(SRM_RED)}">${srmEsc(t('forced_off', { m: -st.forced }))}</span>`;
  const val = !a.active ? `<span class="muted">${srmEsc(t('inactive'))}</span>` : st ? `${st.opening}<span class="muted"> %</span>` : '—';
  let o = `<div class="act"><div class="act-head"><span class="badge" style="${srmTint(col)}">${srmIcon(srmActionIcon(a), 20)}</span>
    <div style="min-width:0"><div class="act-name">${srmEsc(a.title)}</div><div class="act-sub">${srmEsc(sub.join(' · '))} ${pills}</div></div>
    <div class="act-val">${val}</div></div>`;
  if (a.active && st) {
    o += `<div class="meter"><span style="width:${Math.max(0, Math.min(100, st.opening))}%;background:${col}"></span></div>`;
    if (st.hours_equivalent) o += `<div class="muted">${srmEsc(t('hours_eq', { h: srmFmt(hass, st.hours_equivalent, 2) }))}</div>`;
  }
  if (a.active) o += srmTimeline(hass, a, detailed);
  if (detailed && a.active) {
    o += `<div class="periods">${(a.periods || []).map((p) => {
      const txt = srmPeriodText(hass, a, p, cfg);
      return `<div class="per"><span class="dot" style="background:${SRM_PERIOD_COLOUR[p.type]}"></span><span class="h">${p.start} – ${p.end}</span><b>${srmEsc(t(`type_${p.type}`))}</b>${txt ? `<span class="muted">${srmEsc(txt)}</span>` : ''}</div>`;
    }).join('')}</div>`;
    const rows = [];
    if (a.output?.type === 'gpio') rows.push([t('output'), `GPIO ${a.output.gpio} · ${a.output.on_level ? 'On = 1' : 'On = 0'}`]);
    if (a.output?.type === 'remote') rows.push([t('output'), `<code>${srmEsc(`${a.output.host}:${a.output.port}`)}</code> <code>${srmEsc(a.output.order_on)}</code> / <code>${srmEsc(a.output.order_off)}</code>`, true]);
    if (a.mode !== 'on_off') rows.push([t('pid'), `${a.pid.enabled ? 'PID' : 'I'} · Kp ${a.pid.kp} · Ki ${a.pid.ki} · Kd ${a.pid.kd}`]);
    if (rows.length) o += `<dl>${rows.map(([k, v, html]) => `<dt>${srmEsc(k)}</dt><dd>${html ? v : srmEsc(v)}</dd>`).join('')}</dl>`;
  }
  return `${o}</div>`;
}

// Linky / RTE tariff label: TEMPO_BLEU → "Tempo bleu", others in sentence case.
function srmTariff(hass, raw) {
  const tempo = { TEMPO_BLEU: 'tariff_tempo_blue', TEMPO_BLANC: 'tariff_tempo_white', TEMPO_ROUGE: 'tariff_tempo_red' }[raw];
  if (tempo) return srmT(hass, tempo);
  const s = String(raw).replace(/_/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function srmLive(hass, snap) {
  const t = (k, v) => srmT(hass, k, v);
  const home = snap.live?.home || {};
  const p = home.power;
  const exporting = p != null && p < 0;
  const col = exporting ? SRM_TEAL : SRM_BLUE;
  let o = `<div class="hero" style="${srmTint(col)}">${srmIcon('transmission-tower', 28)}
    <div><div class="k">${srmEsc([snap.config?.measure?.house_name, t(exporting ? 'exporting' : 'importing')].filter(Boolean).join(' · '))}</div><div class="v">${srmPower(hass, p == null ? null : Math.abs(p))}</div></div>
    <div class="right"><div class="k">${srmEsc(t('import_today'))} · ${srmEnergy(hass, home.energy_import_today)}</div>
    <div class="k">${srmEsc(t('export_today'))} · ${srmEnergy(hass, home.energy_export_today)}</div></div></div>`;
  const tiles = [];
  const sec = snap.live?.second;
  // Second probe (UxIx2, Shelly with two clamps): named in the router by "nomSondeFixe".
  if (sec) tiles.push([snap.config?.measure?.second_name || t('second_probe'), srmPower(hass, sec.power), `${t('import_today')} ${srmEnergy(hass, sec.energy_import_today)} · ${t('export_today')} ${srmEnergy(hass, sec.energy_export_today)}`, 'flash-outline']);
  for (const s of snap.config?.temperatures || []) {
    const v = snap.live?.temperatures?.[s.channel];
    tiles.push([s.name, v == null ? '—' : `${srmFmt(hass, v, 1)} °C`, srmT(hass, `temp_${s.source}`), 'thermometer']);
  }
  if (snap.live?.tariff) tiles.push([t('tariff'), srmTariff(hass, snap.live.tariff), snap.config?.measure?.tempo_rte ? t('tempo') : '', 'calendar-month']);
  if (tiles.length) o += `<div class="tiles" style="margin-top:10px">${tiles.map(([k, v, m, ic]) => `<div class="tile"><div class="k">${srmIcon(ic, 14)}${srmEsc(k)}</div><div class="v">${srmEsc(v)}</div>${m ? `<div class="m">${srmEsc(m)}</div>` : ''}</div>`).join('')}</div>`;
  return o;
}

function srmDl(rows) {
  const r = rows.filter((x) => x && x[1] != null && x[1] !== '');
  return r.length ? `<dl>${r.map(([k, v]) => `<dt>${srmEsc(k)}</dt><dd>${srmEsc(v)}</dd>`).join('')}</dl>` : '<div class="muted">—</div>';
}

function srmSettings(hass, cfg) {
  const t = (k, v) => srmT(hass, k, v);
  const yn = (b) => t(b ? 'yes' : 'no');
  const box = (icon, title, body) => `<div class="box"><h3>${srmIcon(icon, 18)}${srmEsc(title)}</h3>${body}</div>`;
  const r = cfg.router, m = cfg.measure, n = cfg.network, c = cfg.clock, q = cfg.mqtt, hw = cfg.hardware;
  const out = [];
  out.push(box('solar-power-variant', t('sec_router'), srmDl([
    [t('name'), r.name], [t('firmware'), r.version ? `F1ATB ${r.version}` : null], [t('board'), r.board],
    [t('hostname'), r.hostname], [t('expert'), t(r.expert_mode ? 'expert_on' : 'expert_off')],
  ])));
  out.push(box('gauge', t('sec_measure'), srmDl([
    [t('source'), m.source_label], [t('external_ip'), m.external_ip], [t('house_probe'), m.house_name],
    [t('second_name'), m.second_name], [t('topic'), m.mqtt_topic], ['Enphase', m.enphase_serial],
    [t('reactivity'), m.reactivity], [t('tempo'), yn(m.tempo_rte)],
  ])));
  out.push(box('sync', t('sec_network'), srmDl([
    [t('mode'), t(`net_${n.mode}`)], [t('ssid'), n.ssid], [t('addressing'), n.dhcp ? t('dhcp') : t('fixed_ip')],
    [t('fixed_ip'), n.ip], [t('gateway'), n.gateway], [t('mask'), n.mask], [t('dns'), n.dns],
    [t('wifi_sleep'), yn(n.wifi_sleep)], [t('partners'), (n.partners || []).join(', ')],
  ])));
  out.push(box('history', t('sec_clock'), srmDl([[t('mode'), t(`clk_${c.mode}`)], [t('ntp'), c.mode === 'internet' ? c.ntp_server : null]])));
  out.push(box('sync', t('sec_mqtt'), q.enabled ? srmDl([
    [t('broker'), q.broker ? `${q.broker}:${q.port}` : null], [t('interval'), `${q.interval_s} s`], [t('prefix'), q.prefix],
    [t('prefix_state'), q.prefix_state], [t('device_name'), q.device_name], [t('subscribe'), yn(q.subscribe)],
  ]) : `<div class="muted">${srmEsc(t('disabled'))}</div>`));
  out.push(box('cog-outline', t('sec_hardware'), srmDl([
    [t('triac'), hw.triac], [t('uxi'), hw.uxi], [t('serial'), hw.serial], [t('display'), hw.display],
    [t('ds18b20'), hw.ds18b20], [t('pwm'), `${hw.pwm_hz} Hz`],
  ])));
  out.push(box('thermometer', t('sec_temps'), (cfg.temperatures || []).length ? srmDl(cfg.temperatures.map((s) => [
    s.name, [t(`temp_${s.source}`), s.mqtt_topic, s.external_ip, s.offset ? `${t('offset')} ${s.offset}°` : ''].filter(Boolean).join(' · '),
  ])) : '<div class="muted">—</div>'));
  return `<div class="grid">${out.join('')}</div>`;
}

// Base element: subscription to one router's snapshot.
class SrmBase extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._snap = null;
    this._error = null;
    this._unsub = null;
    this._entry = null;
  }
  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    const dark = !!hass?.themes?.darkMode;
    if (dark !== this._dark) { this._dark = dark; if (!first) this._render(); }
    if (first || (!this._unsub && this.isConnected)) this._subscribe();
  }
  get hass() { return this._hass; }
  connectedCallback() { if (this._hass && !this._unsub) this._subscribe(); this._render(); }
  disconnectedCallback() { this._unsubscribe(); }
  _unsubscribe() {
    if (this._unsub) { this._unsub.then((u) => u && u()).catch(() => {}); this._unsub = null; }
  }
  async _subscribe() {
    if (!this._hass?.connection || this._unsub) return;
    const msg = { type: 'solar_router_manager/subscribe' };
    if (this._entry) msg.entry_id = this._entry;
    this._unsub = this._hass.connection.subscribeMessage((snap) => { this._snap = snap; this._error = null; this._render(); }, msg);
    this._unsub.catch((err) => { this._error = err?.code || 'error'; this._unsub = null; this._render(); });
  }
  _switch(entryId) {
    this._entry = entryId;
    this._snap = null;
    this._unsubscribe();
    this._subscribe();
    this._render();
  }
  _t(k, v) { return srmT(this._hass, k, v); }
  _header(extra = '') {
    const s = this._snap;
    const sky = srmSky(this._dark);
    const routing = !!Object.values(s?.actions?.actions || {}).some((a) => a.opening > 0);
    const n = (s?.config?.actions || []).filter((a) => a.active).length;
    const sub = s ? [s.config?.router?.version ? `F1ATB ${s.config.router.version}` : 'F1ATB', s.config?.measure?.source_label, this._t('actions_n', { n })].filter(Boolean).join(' · ') : this._t('loading');
    const modePill = s?.mode ? `<span class="pill" style="${srmSolid(s.mode === 'mqtt' ? SRM_VIOLET : SRM_BLUE)};color:${srmInk(s.mode === 'mqtt' ? SRM_VIOLET : SRM_BLUE)}">${s.mode.toUpperCase()}</span>` : '';
    const status = s && !s.available ? `<span class="pill" style="${srmSolid(SRM_RED)};color:${srmInk(SRM_RED)}">${srmEsc(this._t('unavailable'))}</span>` : '';
    return `<header class="banner" style="--txt:${this._dark ? '#F1F1F1' : '#1F2A37'};--sub:${this._dark ? '#C9CFD8' : '#4A5563'};--sky:${sky.sky};--ground:${sky.ground};--btn:${this._dark ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.65)'}">
      ${srmScene(this._dark, routing, this._sceneShift || 0)}
      <div class="bar">${extra}<span class="badge" style="${srmSolid(SRM_AMBER)};color:${SRM_AMBER}">${srmIcon('solar-power-variant', 24)}</span>
      <div class="titles"><div class="title">${srmEsc(s?.config?.router?.name || s?.title || this._t('router'))} ${modePill} ${status}</div><div class="sub">${srmEsc(sub)}</div></div>
      ${this._headerButtons ? this._headerButtons() : ''}</div></header>`;
  }
}

// ── Sidebar panel ────────────────────────────────────────────────────────────
class SolarRouterManagerPanel extends SrmBase {
  constructor() { super(); this._tab = 'overview'; this._routers = []; this._sceneShift = 130; }
  set narrow(v) { this._narrow = v; this._render(); }
  set panel(_v) {}
  set route(_v) {}
  async _subscribe() {
    if (!this._hass?.connection) return;
    if (!this._routersLoaded) {
      this._routersLoaded = true;
      try { this._routers = await this._hass.callWS({ type: 'solar_router_manager/routers' }); } catch (_e) { this._routers = []; }
      if (!this._routers.length) { this._error = 'not_found'; this._render(); return; }
      this._entry = this._entry || this._routers[0].entry_id;
    }
    return super._subscribe();
  }
  _headerButtons() {
    const pick = this._routers.length > 1
      ? `<select class="pick" id="pick" aria-label="${srmEsc(this._t('ed_router'))}">${this._routers.map((r) => `<option value="${srmEsc(r.entry_id)}" ${r.entry_id === this._entry ? 'selected' : ''}>${srmEsc(r.title)}</option>`).join('')}</select>` : '';
    const open = this._snap?.url ? `<a class="round" href="${srmEsc(this._snap.url)}" target="_blank" rel="noreferrer" title="${srmEsc(this._t('open_router'))}">${srmIcon('information-outline', 18)}</a>` : '';
    return `${pick}${open}<button class="round" id="refresh" title="${srmEsc(this._t('refresh'))}">${srmIcon('refresh', 18)}</button>`;
  }
  _render() {
    if (!this.shadowRoot) return;
    const s = this._snap;
    const menu = this._narrow ? `<button class="round" id="menu" aria-label="menu">${srmIcon('menu', 18)}</button>` : '';
    let body;
    if (this._error === 'not_found') body = `<div class="empty">${srmEsc(this._t('no_router'))}</div>`;
    else if (!s?.config) body = `<div class="empty">${srmEsc(this._t('loading'))}</div>`;
    else if (this._tab === 'actions') body = this._actionsTab(s);
    else if (this._tab === 'settings') body = srmSettings(this._hass, s.config);
    else body = this._overviewTab(s);
    const tabs = ['overview', 'actions', 'settings'].map((k) => `<button class="tab ${this._tab === k ? 'on' : ''}" data-tab="${k}">${srmEsc(this._t(`tab_${k}`))}</button>`).join('');
    const foot = s?.config_updated ? `<div class="muted" style="text-align:center">${srmEsc(this._t('updated', { t: new Date(s.config_updated).toLocaleTimeString(this._hass?.locale?.language) }))}</div>` : '';
    this.shadowRoot.innerHTML = `<style>${SRM_CSS}
      :host{height:100%;background:var(--primary-background-color)}
      .scroll{height:100%;overflow-y:auto}
      main{padding:12px 16px 32px;max-width:1100px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
      </style><div class="scroll">${this._header(menu)}<nav class="tabs">${tabs}</nav><main>${body}${foot}</main></div>`;
    const root = this.shadowRoot;
    root.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { this._tab = b.dataset.tab; this._render(); }));
    root.getElementById('menu')?.addEventListener('click', () => this.dispatchEvent(new Event('hass-toggle-menu', { bubbles: true, composed: true })));
    root.getElementById('refresh')?.addEventListener('click', () => this._hass.callWS({ type: 'solar_router_manager/refresh', entry_id: this._entry }));
    root.getElementById('pick')?.addEventListener('change', (e) => this._switch(e.target.value));
  }
  _overviewTab(s) {
    const t = (k, v) => this._t(k, v);
    const acts = (s.config.actions || []).filter((a) => a.active);
    const e = s.esp32 || {};
    const board = srmDl([
      [t('data_source'), s.mode === 'mqtt' ? 'MQTT' : 'HTTP'],
      [t('last_measure'), s.updated ? new Date(s.updated).toLocaleTimeString(this._hass?.locale?.language) : null],
      [t('uptime'), srmDuration(this._hass, e.uptime_hours)], [t('wifi'), e.rssi != null ? `${e.rssi} dBm${e.ssid ? ` · ${e.ssid}` : ''}` : null],
      ['IP', e.ip], [t('heap'), e.free_heap != null ? `${srmFmt(this._hass, e.free_heap / 1024)} ko` : null],
    ]);
    const msgs = (e.messages || []).length ? `<div class="box"><h3>${srmIcon('history', 18)}${srmEsc(t('messages'))}</h3><div class="msgs">${e.messages.slice().reverse().map((m) => `<div>${srmEsc(m)}</div>`).join('')}</div></div>` : '';
    return `<div class="box"><h3>${srmIcon('home-lightning-bolt-outline', 18)}${srmEsc(t('grid'))}<span class="aside">${srmEsc(s.live?.date || '')}</span></h3>${srmLive(this._hass, s)}</div>
      <div class="box"><h3>${srmIcon('water-boiler', 18)}${srmEsc(t('live_actions'))}</h3>${acts.length ? acts.map((a) => srmAction(this._hass, s, a, false)).join('') : `<div class="muted">—</div>`}</div>
      <div class="grid"><div class="box"><h3>${srmIcon('cog-outline', 18)}${srmEsc(t('board'))}</h3>${board}</div>${msgs}</div>`;
  }
  _actionsTab(s) {
    const acts = s.config.actions || [];
    const active = acts.filter((a) => a.active);
    // Inactive actions in one line; the triac action is left out when no triac is wired.
    const idle = acts.filter((a) => !a.active && a.present !== false).map((a) => a.title);
    const idleLine = idle.length ? `<div class="muted" style="margin-top:10px">${srmEsc(this._t('inactive_actions', { names: idle.join(', ') }))}</div>` : '';
    return `<div class="box"><h3>${srmIcon('calendar-month', 18)}${srmEsc(this._t('schedule'))}<span class="aside">${srmLegend(this._hass)}</span></h3>
      ${active.map((a) => srmAction(this._hass, s, a, true)).join('') || '<div class="muted">—</div>'}${idleLine}</div>`;
  }
}

// ── Lovelace card ────────────────────────────────────────────────────────────
class SolarRouterManagerCard extends SrmBase {
  static getStubConfig() { return { show_live: true, show_actions: true, show_settings: false }; }
  static getConfigElement() { return document.createElement('solar-router-manager-card-editor'); }
  setConfig(config) {
    this._config = { show_live: true, show_actions: true, show_settings: false, ...config };
    if ((config.entry_id || null) !== this._entry) { this._entry = config.entry_id || null; if (this._hass) this._switch(this._entry); }
    this._render();
  }
  getCardSize() { return 6; }
  getGridOptions() { return { columns: 12, min_columns: 6, rows: 'auto' }; }
  _render() {
    if (!this.shadowRoot || !this._config) return;
    const s = this._snap;
    const c = this._config;
    let body = '';
    if (this._error === 'not_found') body = `<div class="empty">${srmEsc(this._t('no_router'))}</div>`;
    else if (!s?.config) body = `<div class="empty">${srmEsc(this._t('loading'))}</div>`;
    else {
      if (c.show_live) body += srmLive(this._hass, s);
      if (c.show_actions) {
        const acts = (s.config.actions || []).filter((a) => a.active);
        body += `<div class="sect">${acts.map((a) => srmAction(this._hass, s, a, !!c.detailed)).join('') || '<div class="muted">—</div>'}</div>`;
        if (acts.length) body += srmLegend(this._hass);
      }
      if (c.show_settings) {
        const r = s.config.router, m = s.config.measure, n = s.config.network;
        body += `<div class="sect">${srmDl([
          [this._t('board'), r.board], [this._t('source'), m.source_label], [this._t('sec_network'), this._t(`net_${n.mode}`)],
          ['MQTT', s.config.mqtt.enabled ? s.config.mqtt.broker : this._t('disabled')], [this._t('expert'), this._t(r.expert_mode ? 'expert_on' : 'expert_off')],
        ])}</div>`;
      }
    }
    this.shadowRoot.innerHTML = `<style>${SRM_CSS}
      ha-card{overflow:hidden}
      .content{padding:12px 14px 14px;display:flex;flex-direction:column;gap:12px}
      .sect{background:var(--secondary-background-color);border-radius:12px;padding:12px}
      .sect .act + .act{border-top-color:var(--divider-color)}
      .sect .tl{background:var(--card-background-color)}
      </style><ha-card>${this._header()}<div class="content">${body}</div></ha-card>`;
  }
}

class SolarRouterManagerCardEditor extends HTMLElement {
  setConfig(config) { this._config = { ...config }; this._render(); }
  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) hass.callWS({ type: 'solar_router_manager/routers' }).then((r) => { this._routers = r; this._render(); }).catch(() => {});
  }
  _render() {
    if (!this._config) return;
    const t = (k) => srmT(this._hass, k);
    const routers = this._routers || [];
    const box = (key, label) => `<label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-k="${key}" ${this._config[key] ? 'checked' : ''}>${srmEsc(label)}</label>`;
    this.innerHTML = `<div style="padding:4px 0">
      <label style="display:block;margin-bottom:8px">${srmEsc(t('ed_router'))}<br>
        <select data-k="entry_id" style="width:100%;padding:6px;margin-top:4px">${['', ...routers.map((r) => r.entry_id)].map((id) => `<option value="${srmEsc(id)}" ${(this._config.entry_id || '') === id ? 'selected' : ''}>${srmEsc(id ? routers.find((r) => r.entry_id === id).title : '—')}</option>`).join('')}</select></label>
      <div>${srmEsc(t('ed_sections'))}</div>
      ${box('show_live', t('ed_live'))}${box('show_actions', t('ed_actions'))}${box('detailed', t('schedule'))}${box('show_settings', t('ed_settings'))}</div>`;
    this.querySelectorAll('[data-k]').forEach((el) => el.addEventListener('change', () => {
      const k = el.dataset.k;
      const v = el.type === 'checkbox' ? el.checked : el.value;
      const cfg = { ...this._config, [k]: v };
      if (k === 'entry_id' && !v) delete cfg.entry_id;
      this._config = cfg;
      this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: cfg }, bubbles: true, composed: true }));
    }));
  }
}

if (!customElements.get('solar-router-manager-panel')) customElements.define('solar-router-manager-panel', SolarRouterManagerPanel);
if (!customElements.get('solar-router-manager-card')) {
  customElements.define('solar-router-manager-card', SolarRouterManagerCard);
  customElements.define('solar-router-manager-card-editor', SolarRouterManagerCardEditor);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'solar-router-manager-card',
    name: 'Solar Router Manager',
    description: 'F1ATB solar router: live values, actions and their 24 h schedule, configuration.',
    preview: false,
  });
  console.info(`%c SOLAR-ROUTER-MANAGER %c ${SRM_VERSION} `, `color:#fff;background:${SRM_AMBER};font-weight:700`, `color:${SRM_AMBER};background:#fff`);
}
