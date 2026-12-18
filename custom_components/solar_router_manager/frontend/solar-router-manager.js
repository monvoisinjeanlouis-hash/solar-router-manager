// Solar Router Manager — sidebar panel and Lovelace card for F1ATB solar routers.
// One vanilla script, no dependency: it only renders the snapshot pushed by the integration
// (websocket `solar_router_manager/subscribe`).
const SRM_VERSION = '0.3.7';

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
  'plus': 'M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z',
  'trash-can-outline': 'M9,3V4H4V6H5V19A2,2 0 0,0 7,21H17A2,2 0 0,0 19,19V6H20V4H15V3H9M7,6H17V19H7V6M9,8V17H11V8H9M13,8V17H15V8H13Z',
  'pencil-outline': 'M14.06,9L15,9.94L5.92,19H5V18.08L14.06,9M17.66,3C17.41,3 17.15,3.1 16.96,3.29L15.13,5.12L18.88,8.87L20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18.17,3.09 17.92,3 17.66,3M14.06,6.19L3,17.25V21H6.75L17.81,9.94L14.06,6.19Z',
  'undo': 'M12.5,8C9.85,8 7.45,9 5.6,10.6L2,7V16H11L7.38,12.38C8.77,11.22 10.54,10.5 12.5,10.5C16.04,10.5 19.05,12.81 20.1,16L22.47,15.22C21.08,11.03 17.15,8 12.5,8Z',
  'power': 'M16.56,5.44L15.11,6.89C16.84,7.94 18,9.83 18,12A6,6 0 0,1 12,18A6,6 0 0,1 6,12C6,9.83 7.16,7.94 8.88,6.88L7.44,5.44C5.36,6.88 4,9.28 4,12A8,8 0 0,0 12,20A8,8 0 0,0 20,12C20,9.28 18.64,6.88 16.56,5.44M13,3H11V13H13',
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
    // orders and editor
    ctl_for: 'for', ctl_on: 'Force on', ctl_off: 'Force off', ctl_auto: 'Auto', ctl_edit: 'Edit', min: 'min',
    rule_active: 'rule « {name} » active', via_mqtt: 'orders by MQTT', via_http: 'orders by HTTP', add_action: 'Add an action', undo: 'Undo the last change',
    confirm_undo: 'Put the actions back as they were before the change of {t}?', toast_undone: 'Previous actions restored',
    toast_order_mqtt: 'Order sent by MQTT', toast_order_http: 'Order sent to the router (HTTP)',
    toast_nothing: 'Nothing changed', toast_saved_mqtt: 'Changes sent by MQTT', toast_saved_http: 'Actions saved in the router',
    confirm_save: 'Write these actions to the router? The previous ones are kept so you can undo.',
    confirm_delete: 'Delete this action from the router? You can undo it afterwards.',
    cancel: 'Cancel', ed_new_action: 'New action', ed_edit_action: 'Edit « {name} »', f_title: 'Title',
    ed_output_type: 'Command', ed_output_gpio: 'Local output (GPIO)', ed_output_remote: 'Remote order (HTTP)',
    ed_host: 'Host', ed_order_on: 'On order', ed_order_off: 'Off order', ed_level: 'Level when on',
    ed_level_high: 'On = 1 (high)', ed_level_low: 'On = 0 (low)', f_repeat_s: 'Repeat', f_delay_s: 'Delay',
    ed_repeat_hint: 'Period of repetition of the order, 0 = none.', ed_delay_hint: 'Time between two changes, against oscillations.',
    f_force_opening: 'Opening when forced', ed_pid_on: 'PID on (otherwise integral only)',
    f_on_opening: 'Opening', f_on_below_w: 'On if Pw <', f_off_above_w: 'Off if Pw >', f_threshold_w: 'Threshold Pw', f_max_opening: 'Max opening',
    ed_conditions: 'Conditions', ed_cond_temp: 'Temperature', ed_cond_action: 'Other action', ed_opened_min: 'opened ≥',
    ed_opened_max: 'opened ≤', ed_off_below: 'off if ≤', ed_on_above: 'on if ≥', ed_add_period: 'Add a period',
    ed_del_period: 'Delete this period', ed_delete: 'Delete the action', ed_save: 'Save', ed_saving: 'Saving…', period_n: 'Period {n}',
    f_kp: 'Kp', f_ki: 'Ki', f_kd: 'Kd', f_port: 'Port', f_end: 'end', f_hours_min: 'opened ≥', f_hours_max: 'opened ≤',
    f_off_below: 'off if ≤', f_on_above: 'on if ≥', f_t_min: 'T ≥', f_t_max: 'T ≤',
    err_actions_count: 'At most {max} actions.', err_triac_first: 'The triac action must stay first.',
    err_title_required: 'A title is required.', err_title_too_long: 'The title is limited to {max} characters.',
    err_title_duplicate: 'Another action has the same title.', err_mode_invalid: 'This mode is not available for this action.',
    err_gpio_invalid: 'GPIO {gpio} cannot be used on this board.', err_gpio_duplicate: 'GPIO {gpio} is already used by « {other} ».',
    err_host_required: 'The host of the remote order is required.', err_order_invalid: 'The orders must not contain line breaks or separators.',
    err_output_required: 'Choose an output.', err_periods_count: 'From 1 to {max} periods.',
    err_period_order: 'Each period must end after the previous one.', err_time_invalid: 'Invalid time ({field}).',
    err_period_type: 'Invalid period type.', err_value_range: '{field} must be between {min} and {max}.',
    err_thresholds_order: 'The "on" threshold must be lower than the "off" one.', err_condition_temperature: 'Unknown temperature sensor.',
    err_condition_action: 'An action cannot depend on itself.', err_tariffs_invalid: 'Unknown tariff.', err_tariffs_empty: 'Tick at least one tariff.',
    err_action_unknown: 'Unknown action.', err_period_unknown: 'Unknown period.', err_order_missing: 'No order given.',
    err_router_error: 'The router refused or did not answer: {message}', err_not_found: 'Router not found.',
    err_unauthorized: 'Only administrators can change the router.',
    // rules
    tab_rules: 'Rules', rules_intro: 'A rule changes the mode of an action, or the thresholds of one of its periods, while Home Assistant conditions are met, then puts its settings back.',
    add_rule: 'Add a rule', no_rules: 'No rule yet.', rule_new: 'New rule', rule_edit: 'Edit « {name} »', rule_name: 'Name', rule_action: 'Action',
    rule_when: 'Starts when', rule_until: 'Ends when (optional)', rule_until_hint: 'Without end conditions, the rule ends as soon as its conditions are no longer met. Use them for a hysteresis (e.g. starts above 94 %, ends below 90 %).',
    rule_change: 'During the rule', rule_mode: 'Mode', rule_keep_mode: '— keep the mode', rule_period: 'Period whose thresholds change', rule_no_period: '— no threshold change',
    rule_restore: 'Put the settings back when the rule ends', rule_kept: 'change kept at the end', rule_on: 'active', rule_off: 'waiting', rule_broken: 'invalid',
    rule_delete: 'Delete the rule', confirm_rule_delete: 'Delete the rule « {name} »? If it is active, the action gets its own settings back.',
    toast_rule_saved: 'Rule saved', toast_rule_deleted: 'Rule deleted', rule_current: 'now {v}',
    cond_and: ' and ', cond_or: ' or ', cond_not: 'not ', cond_template: 'template', cond_after: 'after {t}', cond_before: 'before {t}', cond_sun: 'sun', cond_other: '{c} condition',
    cond_entity: 'Entity', cond_above: 'above', cond_below: 'below', cond_is: 'is', cond_value: 'Value', cond_none: 'none',
    cond_json_hint: 'Home Assistant’s condition editor could not be loaded: conditions in JSON, as in an automation.', cond_json_bad: 'Invalid JSON.',
    err_name_required: 'Give the rule a name.', err_invalid_conditions: 'These conditions are not valid.', err_nothing_to_change: 'Choose a mode, or a period and its thresholds.',
    err_no_threshold: 'Give at least one threshold for this period.', err_period_missing: 'Choose the period whose thresholds change.', err_rule_unknown: 'This rule no longer exists.',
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
    ctl_for: 'pendant', ctl_on: 'Forcer On', ctl_off: 'Forcer Off', ctl_auto: 'Auto', ctl_edit: 'Modifier', min: 'min',
    rule_active: 'règle « {name} » en cours', via_mqtt: 'ordres par MQTT', via_http: 'ordres par HTTP', add_action: 'Ajouter une action', undo: 'Annuler la dernière modification',
    confirm_undo: 'Remettre les actions telles qu’elles étaient avant la modification de {t} ?', toast_undone: 'Actions précédentes restaurées',
    toast_order_mqtt: 'Ordre envoyé par MQTT', toast_order_http: 'Ordre envoyé au routeur (HTTP)',
    toast_nothing: 'Aucun changement', toast_saved_mqtt: 'Modifications envoyées par MQTT', toast_saved_http: 'Actions enregistrées dans le routeur',
    confirm_save: 'Écrire ces actions dans le routeur ? Les précédentes sont conservées pour pouvoir annuler.',
    confirm_delete: 'Supprimer cette action du routeur ? Vous pourrez annuler ensuite.',
    cancel: 'Annuler', ed_new_action: 'Nouvelle action', ed_edit_action: 'Modifier « {name} »', f_title: 'Titre',
    ed_output_type: 'Commande', ed_output_gpio: 'Sortie locale (GPIO)', ed_output_remote: 'Ordre distant (HTTP)',
    ed_host: 'Hôte', ed_order_on: 'Ordre On', ed_order_off: 'Ordre Off', ed_level: 'Niveau à l’état On',
    ed_level_high: 'On = 1 (haut)', ed_level_low: 'On = 0 (bas)', f_repeat_s: 'Répétition', f_delay_s: 'Temporisation',
    ed_repeat_hint: 'Période de répétition de l’ordre, 0 = pas de répétition.', ed_delay_hint: 'Délai entre deux changements d’état, contre les oscillations.',
    f_force_opening: 'Ouverture si forcée', ed_pid_on: 'PID On (sinon intégral seul)',
    f_on_opening: 'Ouverture', f_on_below_w: 'On si Pw <', f_off_above_w: 'Off si Pw >', f_threshold_w: 'Seuil Pw', f_max_opening: 'Ouverture max',
    ed_conditions: 'Conditions', ed_cond_temp: 'Température', ed_cond_action: 'Autre action', ed_opened_min: 'ouverte ≥',
    ed_opened_max: 'ouverte ≤', ed_off_below: 'Off si ≤', ed_on_above: 'On si ≥', ed_add_period: 'Ajouter une période',
    ed_del_period: 'Supprimer cette période', ed_delete: 'Supprimer l’action', ed_save: 'Enregistrer', ed_saving: 'Enregistrement…', period_n: 'Période {n}',
    f_kp: 'Kp', f_ki: 'Ki', f_kd: 'Kd', f_port: 'Port', f_end: 'fin', f_hours_min: 'ouverte ≥', f_hours_max: 'ouverte ≤',
    f_off_below: 'Off si ≤', f_on_above: 'On si ≥', f_t_min: 'T ≥', f_t_max: 'T ≤',
    err_actions_count: '{max} actions au maximum.', err_triac_first: 'L’action triac doit rester la première.',
    err_title_required: 'Un titre est obligatoire.', err_title_too_long: 'Le titre est limité à {max} caractères.',
    err_title_duplicate: 'Une autre action porte le même titre.', err_mode_invalid: 'Ce mode n’est pas possible pour cette action.',
    err_gpio_invalid: 'Le GPIO {gpio} n’est pas utilisable sur cette carte.', err_gpio_duplicate: 'Le GPIO {gpio} est déjà utilisé par « {other} ».',
    err_host_required: 'L’hôte de l’ordre distant est obligatoire.', err_order_invalid: 'Les ordres ne doivent contenir ni retour à la ligne ni séparateur.',
    err_output_required: 'Choisissez une sortie.', err_periods_count: 'De 1 à {max} périodes.',
    err_period_order: 'Chaque période doit finir après la précédente.', err_time_invalid: 'Heure invalide ({field}).',
    err_period_type: 'Type de période invalide.', err_value_range: '{field} doit être entre {min} et {max}.',
    err_thresholds_order: 'Le seuil « On » doit être inférieur au seuil « Off ».', err_condition_temperature: 'Sonde de température inconnue.',
    err_condition_action: 'Une action ne peut pas dépendre d’elle-même.', err_tariffs_invalid: 'Tarif inconnu.', err_tariffs_empty: 'Cochez au moins un tarif.',
    err_action_unknown: 'Action inconnue.', err_period_unknown: 'Période inconnue.', err_order_missing: 'Aucun ordre donné.',
    err_router_error: 'Le routeur a refusé ou n’a pas répondu : {message}', err_not_found: 'Routeur introuvable.',
    err_unauthorized: 'Seuls les administrateurs peuvent modifier le routeur.',
    // règles
    tab_rules: 'Règles', rules_intro: 'Une règle change le mode d’une action, ou les seuils d’une de ses périodes, tant que des conditions de Home Assistant sont remplies, puis remet ses réglages.',
    add_rule: 'Ajouter une règle', no_rules: 'Aucune règle pour l’instant.', rule_new: 'Nouvelle règle', rule_edit: 'Modifier « {name} »', rule_name: 'Nom', rule_action: 'Action',
    rule_when: 'Commence quand', rule_until: 'Se termine quand (facultatif)', rule_until_hint: 'Sans conditions de fin, la règle se termine dès que ses conditions ne sont plus remplies. Elles servent à une hystérésis (par ex. début au-dessus de 94 %, fin en dessous de 90 %).',
    rule_change: 'Pendant la règle', rule_mode: 'Mode', rule_keep_mode: '— garder le mode', rule_period: 'Période dont les seuils changent', rule_no_period: '— pas de changement de seuils',
    rule_restore: 'Remettre les réglages à la fin de la règle', rule_kept: 'changement gardé à la fin', rule_on: 'en cours', rule_off: 'en attente', rule_broken: 'invalide',
    rule_delete: 'Supprimer la règle', confirm_rule_delete: 'Supprimer la règle « {name} » ? Si elle est en cours, l’action retrouve ses réglages.',
    toast_rule_saved: 'Règle enregistrée', toast_rule_deleted: 'Règle supprimée', rule_current: 'actuellement {v}',
    cond_and: ' et ', cond_or: ' ou ', cond_not: 'non ', cond_template: 'modèle', cond_after: 'après {t}', cond_before: 'avant {t}', cond_sun: 'soleil', cond_other: 'condition {c}',
    cond_entity: 'Entité', cond_above: 'au-dessus de', cond_below: 'en dessous de', cond_is: 'est', cond_value: 'Valeur', cond_none: 'aucune',
    cond_json_hint: 'L’éditeur de conditions de Home Assistant n’a pas pu être chargé : conditions en JSON, comme dans une automatisation.', cond_json_bad: 'JSON invalide.',
    err_name_required: 'Donnez un nom à la règle.', err_invalid_conditions: 'Ces conditions ne sont pas valides.', err_nothing_to_change: 'Choisissez un mode, ou une période et ses seuils.',
    err_no_threshold: 'Indiquez au moins un seuil pour cette période.', err_period_missing: 'Choisissez la période dont les seuils changent.', err_rule_unknown: 'Cette règle n’existe plus.',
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
.btn{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--divider-color);background:var(--card-background-color);color:var(--primary-text-color);border-radius:16px;padding:5px 12px;font:inherit;font-size:13px;cursor:pointer;white-space:nowrap}
.btn:hover{background:var(--secondary-background-color)}
.btn.primary{background:${SRM_AMBER};border-color:${SRM_AMBER};color:#fff}
.btn.danger{color:${SRM_RED};border-color:color-mix(in srgb,${SRM_RED} 45%,transparent)}
.btn:disabled{opacity:.5;cursor:default}
.btn:focus-visible{outline:2px solid ${SRM_AMBER};outline-offset:2px}
.round.plain{background:transparent;color:var(--secondary-text-color)}
.round.sm{width:28px;height:28px}
.ctl{display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:12px;color:var(--secondary-text-color)}
.ctl .grow,.dlg-foot .grow{flex:1}
.ctl select,.dlg input,.dlg select{font:inherit;font-size:13px;padding:5px 8px;border-radius:8px;border:1px solid var(--divider-color);background:var(--secondary-background-color);color:var(--primary-text-color);box-sizing:border-box;min-width:0}
.chips{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:10px}
#overlay .backdrop{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-start;justify-content:center;z-index:10;overflow-y:auto;padding:24px 12px;box-sizing:border-box}
.dlg{background:var(--card-background-color);color:var(--primary-text-color);border-radius:16px;width:min(760px,100%);display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,.3)}
.dlg-head{display:flex;align-items:center;gap:8px;padding:14px 16px 4px}
.dlg-head h2{margin:0;font-size:18px;font-weight:500;flex:1}
.dlg-body{padding:4px 16px 14px;display:flex;flex-direction:column;gap:10px}
.dlg-body h4{margin:8px 0 0;font-size:12px;font-weight:500;color:var(--secondary-text-color);text-transform:uppercase;letter-spacing:.05em}
.dlg-foot{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 16px;border-top:1px solid var(--divider-color);position:sticky;bottom:0;background:var(--card-background-color);border-radius:0 0 16px 16px}
.err{flex-basis:100%;color:${SRM_RED};font-size:13px}
.row2{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}
.row4{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px}
.fld{display:flex;flex-direction:column;gap:3px;font-size:13px;min-width:0}
.fld > input,.fld > select,.fld .inl{width:100%}
.fld .inl input{flex:1}
.lb{font-size:12px;color:var(--secondary-text-color)}
.hint{font-size:11px;color:var(--secondary-text-color)}
.u{font-size:12px;color:var(--secondary-text-color)}
.inl{display:inline-flex;align-items:center;gap:4px;font-size:12px}
.inl input[type=number]{width:76px}
.chk{display:inline-flex;align-items:center;gap:6px;font-size:13px;cursor:pointer}
.plist{display:flex;flex-direction:column;gap:8px}
.prow{border:1px solid var(--divider-color);border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:8px}
.phead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.phead .dot{width:10px;height:10px;border-radius:3px;flex-shrink:0}
.phead .grow{flex:1}
.ptime{font-variant-numeric:tabular-nums;display:inline-flex;align-items:center;gap:4px;font-size:13px}
.pparams{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
details summary{cursor:pointer;font-size:12px;color:var(--secondary-text-color)}
.crow{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}
.crow > .lb{min-width:90px}
.rule{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--divider-color)}
.rule:first-of-type{border-top:0}
.rule .rmain{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;font-size:13px}
.rule .rname{font-weight:500;font-size:14px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.rule .rbtns{display:flex;gap:6px;flex-wrap:wrap}
.dlg textarea{font:12px/1.4 var(--code-font-family, monospace);width:100%;min-height:110px;box-sizing:border-box;padding:6px 8px;border-radius:8px;border:1px solid var(--divider-color);background:var(--secondary-background-color);color:var(--primary-text-color)}
.cbox{border:1px solid var(--divider-color);border-radius:10px;padding:8px}
#toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(8px);background:var(--primary-text-color);color:var(--card-background-color);padding:10px 16px;border-radius:10px;font-size:14px;opacity:0;transition:opacity .2s,transform .2s;pointer-events:none;z-index:11;max-width:90vw}
#toast.show{opacity:1;transform:translateX(-50%)}
#toast.bad{background:${SRM_RED};color:#fff}
`;

function srmSky(dark) {
  return dark ? { sky: '#1C2740', ground: '#2E3A55', grass: '#3A5A3A' } : { sky: '#DCEBF7', ground: '#5DA03C', grass: '#7CC04F' };
}

// Whether it is night, for the sun or moon of the header illustration: from sun.sun, else the local hour.
function srmIsNight(hass) {
  const sun = hass?.states?.['sun.sun']?.state;
  if (sun === 'below_horizon') return true;
  if (sun === 'above_horizon') return false;
  const h = new Date().getHours();
  return h < 7 || h >= 21;
}

// Header illustration: sun (or moon), a house with panels and the routed water heater, glowing when routing.
// The theme (``dark``) sets the colours; the time of day (``night``) sets the sun or the moon.
// ``shift`` moves the scene left, clear of the header's buttons.
function srmScene(dark, routing, shift = 0, night = dark) {
  const s = srmSky(dark);
  let o = `<svg class="scene" viewBox="0 0 680 90" preserveAspectRatio="xMaxYMax meet" aria-hidden="true"><rect width="680" height="90" fill="${s.sky}"/>`;
  o += night
    ? `<circle cx="540" cy="22" r="10" fill="${dark ? '#F1EFE8' : '#AAB6C8'}"/><circle cx="545" cy="19" r="9" fill="${s.sky}"/>`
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
  if (routing && !night) o += `<path d="M560 30 Q 610 4 655 46" fill="none" stroke="#F5C342" stroke-width="2" stroke-dasharray="3 4" opacity=".9"/>`;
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
function srmAction(hass, snap, a, detailed, controls = '') {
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
    <div class="act-val">${val}</div></div>${controls}`;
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
    this._editor?.updateHass?.(hass);
    const dark = !!hass?.themes?.darkMode;
    const night = srmIsNight(hass);
    if (dark !== this._dark || night !== this._night) { this._dark = dark; this._night = night; if (!first) this._render(); }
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
      ${srmScene(this._dark, routing, this._sceneShift || 0, this._night)}
      <div class="bar">${extra}<span class="badge" style="${srmSolid(SRM_AMBER)};color:${SRM_AMBER}">${srmIcon('solar-power-variant', 24)}</span>
      <div class="titles"><div class="title">${srmEsc(s?.config?.router?.name || s?.title || this._t('router'))} ${modePill} ${status}</div><div class="sub">${srmEsc(sub)}</div></div>
      ${this._headerButtons ? this._headerButtons() : ''}</div></header>`;
  }
}

// ── Sidebar panel ────────────────────────────────────────────────────────────
class SolarRouterManagerPanel extends SrmBase {
  constructor() { super(); this._tab = 'overview'; this._routers = []; this._sceneShift = 130; this._minutes = 60; }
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
  // The page is built once: snapshots only replace #main, so the editor (#overlay) and the toast survive them.
  _skeleton() {
    if (this.shadowRoot.getElementById('main')) return;
    this.shadowRoot.innerHTML = `<style>${SRM_CSS}
      :host{height:100%;background:var(--primary-background-color)}
      .scroll{height:100%;overflow-y:auto}
      main{padding:12px 16px 32px;max-width:1100px;margin:0 auto;display:flex;flex-direction:column;gap:12px}
      </style><div class="scroll" id="main"></div><div id="overlay"></div><div id="toast" role="status" aria-live="polite"></div>`;
    const root = this.shadowRoot;
    const main = root.getElementById('main');
    main.addEventListener('click', (e) => this._onClick(e));
    main.addEventListener('change', (e) => {
      if (e.target.id === 'pick') this._switch(e.target.value);
      if (e.target.id === 'minutes') this._minutes = Number(e.target.value);
    });
    // A snapshot arriving while a list is open would close it: render once it is left.
    main.addEventListener('focusout', () => { if (this._pending) { this._pending = false; setTimeout(() => this._render(), 0); } });
  }
  _render() {
    if (!this.shadowRoot) return;
    this._skeleton();
    const main = this.shadowRoot.getElementById('main');
    const focused = this.shadowRoot.activeElement;
    if (focused && focused.tagName === 'SELECT' && main.contains(focused)) { this._pending = true; return; }
    const s = this._snap;
    const menu = this._narrow ? `<button class="round" data-do="menu" aria-label="menu">${srmIcon('menu', 18)}</button>` : '';
    let body;
    if (this._error === 'not_found') body = `<div class="empty">${srmEsc(this._t('no_router'))}</div>`;
    else if (!s?.config) body = `<div class="empty">${srmEsc(this._t('loading'))}</div>`;
    else if (this._tab === 'actions') body = this._actionsTab(s);
    else if (this._tab === 'settings') body = srmSettings(this._hass, s.config);
    else if (this._tab === 'rules') body = this._rulesTab(s);
    else body = this._overviewTab(s);
    const tabs = ['overview', 'actions', 'rules', 'settings'].map((k) => `<button class="tab ${this._tab === k ? 'on' : ''}" data-tab="${k}">${srmEsc(this._t(`tab_${k}`))}</button>`).join('');
    const foot = s?.config_updated ? `<div class="muted" style="text-align:center">${srmEsc(this._t('updated', { t: new Date(s.config_updated).toLocaleTimeString(this._hass?.locale?.language) }))}</div>` : '';
    main.innerHTML = `${this._header(menu)}<nav class="tabs">${tabs}</nav><main>${body}${foot}</main>`;
  }
  _headerButtons() {
    const pick = this._routers.length > 1
      ? `<select class="pick" id="pick" aria-label="${srmEsc(this._t('ed_router'))}">${this._routers.map((r) => `<option value="${srmEsc(r.entry_id)}" ${r.entry_id === this._entry ? 'selected' : ''}>${srmEsc(r.title)}</option>`).join('')}</select>` : '';
    const open = this._snap?.url ? `<a class="round" href="${srmEsc(this._snap.url)}" target="_blank" rel="noreferrer" title="${srmEsc(this._t('open_router'))}">${srmIcon('information-outline', 18)}</a>` : '';
    return `${pick}${open}<button class="round" data-do="refresh" title="${srmEsc(this._t('refresh'))}">${srmIcon('refresh', 18)}</button>`;
  }
  _onClick(e) {
    const tab = e.target.closest('[data-tab]');
    if (tab) { this._tab = tab.dataset.tab; this._render(); return; }
    const b = e.target.closest('[data-do]');
    if (!b || b.disabled) return;
    const pos = b.dataset.pos != null ? Number(b.dataset.pos) : null;
    switch (b.dataset.do) {
      case 'menu': this.dispatchEvent(new Event('hass-toggle-menu', { bubbles: true, composed: true })); break;
      case 'refresh': this._hass.callWS({ type: 'solar_router_manager/refresh', entry_id: this._entry }); break;
      case 'on': this._order(pos, this._minutes); break;
      case 'off': this._order(pos, -this._minutes); break;
      case 'auto': this._order(pos, 0); break;
      case 'edit': this._openEditor(pos, false); break;
      case 'add': this._openEditor(null, true); break;
      case 'undo': this._undo(); break;
      case 'add-rule': this._openRule(null); break;
      case 'edit-rule': this._openRule(b.dataset.id); break;
      case 'del-rule': this._deleteRule(b.dataset.id); break;
      default: break;
    }
  }
  get _admin() { return !!this._hass?.user?.is_admin; }
  _toast(text, bad = false) {
    const el = this.shadowRoot.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.className = `show${bad ? ' bad' : ''}`;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { el.className = ''; }, bad ? 7000 : 3500);
  }
  async _order(index, minutes) {
    try {
      const res = await this._hass.callWS({ type: 'solar_router_manager/command', entry_id: this._entry, action: index, minutes });
      this._toast(this._t(res?.transport === 'mqtt' ? 'toast_order_mqtt' : 'toast_order_http'));
    } catch (err) {
      this._toast(srmErrorText(this._hass, err, this._snap?.config?.actions), true);
    }
  }
  async _undo() {
    const at = this._snap?.edit?.backup_at;
    const when = at ? new Date(at).toLocaleString(this._hass?.locale?.language) : '';
    if (!window.confirm(this._t('confirm_undo', { t: when }))) return;
    try {
      await this._hass.callWS({ type: 'solar_router_manager/undo_actions', entry_id: this._entry });
      this._toast(this._t('toast_undone'));
    } catch (err) {
      this._toast(srmErrorText(this._hass, err, this._snap?.config?.actions), true);
    }
  }
  _openRule(id) {
    if (!this._snap?.config || !this._admin) return;
    const rule = id ? (this._snap.rules || []).find((r) => r.id === id) : null;
    this._editor = new SrmRuleEditor(this, this._snap, rule);
    this._editor.render();
  }
  async _deleteRule(id) {
    const rule = (this._snap?.rules || []).find((r) => r.id === id);
    if (!rule || !window.confirm(this._t('confirm_rule_delete', { name: rule.name }))) return;
    try {
      await this._hass.callWS({ type: 'solar_router_manager/delete_rule', entry_id: this._entry, rule_id: id });
      this._toast(this._t('toast_rule_deleted'));
    } catch (err) {
      this._toast(srmErrorText(this._hass, err, this._snap?.config?.actions), true);
    }
  }
  _rulesTab(s) {
    const t = (k, v) => this._t(k, v);
    const rules = s.rules || [];
    const add = this._admin ? `<button class="btn primary" data-do="add-rule">${srmIcon('plus', 14)}${srmEsc(t('add_rule'))}</button>` : '';
    const rows = rules.map((r) => {
      const status = r.error ? [SRM_RED, 'rule_broken'] : r.active ? [SRM_AMBER, 'rule_on'] : [SRM_BLUE, 'rule_off'];
      const d = r.data || {};
      const until = (d.end_conditions || []).length ? ` · ${t('rule_until').replace(/\s*\(.*\)$/, '')} : ${srmCondText(this._hass, d.end_conditions)}` : '';
      const btns = this._admin ? `<div class="rbtns"><button class="btn" data-do="edit-rule" data-id="${srmEsc(r.id)}">${srmIcon('pencil-outline', 14)}${srmEsc(t('ctl_edit'))}</button>
        <button class="btn danger" data-do="del-rule" data-id="${srmEsc(r.id)}" title="${srmEsc(t('rule_delete'))}">${srmIcon('trash-can-outline', 14)}</button></div>` : '';
      return `<div class="rule"><div class="rmain"><div class="rname">${srmEsc(r.name)}<span class="pill" style="${srmPill(status[0])}">${srmEsc(t(status[1]))}</span>
          <span class="muted">· ${srmEsc(d.action || '')}</span></div>
        <div>${srmEsc(t('rule_when'))} : ${srmEsc(srmCondText(this._hass, d.conditions))}${srmEsc(until)}</div>
        <div class="muted">${srmEsc(srmRuleChangeText(this._hass, d))}${d.restore === false ? ` · ${srmEsc(t('rule_kept'))}` : ''}</div>
        ${r.error ? `<div class="err">${srmEsc(r.error)}</div>` : ''}</div>${btns}</div>`;
    }).join('');
    const err = s.rules_error ? `<div class="err">${srmEsc(t('err_router_error', { message: s.rules_error }))}</div>` : '';
    return `<div class="box"><h3>${srmIcon('sync', 18)}${srmEsc(t('tab_rules'))}<span class="aside">${add}</span></h3>
      <div class="muted" style="margin-bottom:6px">${srmEsc(t('rules_intro'))}</div>${err}
      ${rows || `<div class="empty">${srmEsc(t('no_rules'))}</div>`}</div>`;
  }
  _openEditor(pos, isNew) {
    if (!this._snap?.config || !this._admin) return;
    this._editor = new SrmEditor(this, this._snap, pos, isNew);
    this._editor.render();
  }
  // Order buttons of one action, for administrators.
  _controls(s, a, pos) {
    if (!this._admin) return '';
    const t = (k, v) => this._t(k, v);
    const transport = s.edit?.order_transport?.[a.index];
    const via = transport ? `<span class="pill" style="${srmPill(transport === 'mqtt' ? SRM_VIOLET : SRM_BLUE)}">${srmEsc(t(transport === 'mqtt' ? 'via_mqtt' : 'via_http'))}</span>` : '';
    const forced = !!s.actions?.actions?.[a.index]?.forced;
    const orders = a.active ? `<button class="btn" data-do="on" data-pos="${pos}">${srmIcon('power', 14)}${srmEsc(t('ctl_on'))}</button>
      <button class="btn" data-do="off" data-pos="${pos}">${srmIcon('close', 14)}${srmEsc(t('ctl_off'))}</button>
      ${forced ? `<button class="btn" data-do="auto" data-pos="${pos}">${srmIcon('sync', 14)}${srmEsc(t('ctl_auto'))}</button>` : ''}` : '';
    // Rules (set up on the integration's page) changing this action right now.
    const rules = (s.rules || []).filter((r) => r.active && (String(r.action).toLowerCase() === a.title.toLowerCase() || String(r.action) === String(a.index)))
      .map((r) => `<span class="pill" style="${srmPill(SRM_AMBER)}">${srmIcon('sync', 12)}${srmEsc(t('rule_active', { name: r.name }))}</span>`).join('');
    return `<div class="ctl">${orders}${via}${rules}<span class="grow"></span>
      <button class="btn" data-do="edit" data-pos="${pos}">${srmIcon('pencil-outline', 14)}${srmEsc(t('ctl_edit'))}</button></div>`;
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
    const t = (k, v) => this._t(k, v);
    const acts = (s.config.actions || []).map((a, pos) => ({ a, pos }));
    const active = acts.filter(({ a }) => a.active);
    // Inactive actions in one line; the triac action is left out when no triac is wired.
    const idle = acts.filter(({ a }) => !a.active && a.present !== false);
    let idleLine = '';
    if (idle.length && this._admin) {
      idleLine = `<div class="chips"><span class="muted">${srmEsc(t('inactive'))} :</span>${idle.map(({ a, pos }) => `<button class="btn" data-do="edit" data-pos="${pos}">${srmIcon('pencil-outline', 14)}${srmEsc(a.title)}</button>`).join('')}</div>`;
    } else if (idle.length) {
      idleLine = `<div class="muted" style="margin-top:10px">${srmEsc(t('inactive_actions', { names: idle.map(({ a }) => a.title).join(', ') }))}</div>`;
    }
    let tools = '';
    if (this._admin) {
      const minutes = this._minutes;
      const anyActive = active.length > 0;
      tools = `<div class="ctl" style="margin-bottom:10px">
        ${anyActive ? `<span>${srmEsc(t('ctl_for'))}</span><select id="minutes" aria-label="${srmEsc(t('ctl_for'))}">${SRM_FORCE_MINUTES.map((m) => `<option value="${m}" ${m === minutes ? 'selected' : ''}>${m >= 60 ? `${m / 60} h` : `${m} ${t('min')}`}</option>`).join('')}</select>` : ''}
        <span class="grow"></span>
        ${s.edit?.can_undo ? `<button class="btn" data-do="undo">${srmIcon('undo', 14)}${srmEsc(t('undo'))}</button>` : ''}
        ${(s.config.actions || []).length < 10 ? `<button class="btn" data-do="add">${srmIcon('plus', 14)}${srmEsc(t('add_action'))}</button>` : ''}</div>`;
    }
    return `<div class="box"><h3>${srmIcon('calendar-month', 18)}${srmEsc(t('schedule'))}<span class="aside">${srmLegend(this._hass)}</span></h3>${tools}
      ${active.map(({ a, pos }) => srmAction(this._hass, s, a, true, this._controls(s, a, pos))).join('') || '<div class="muted">—</div>'}${idleLine}</div>`;
  }
}

// ── Action editor and orders (administrators) ────────────────────────────────
const SRM_MODES = { triac: ['inactive', 'phase', 'half', 'multi', 'burst'], relay: ['inactive', 'on_off', 'half', 'multi', 'burst', 'pwm'] };
const SRM_TARIFFS = ['hp', 'hc', 'tempo_blue', 'tempo_white', 'tempo_red'];
const SRM_FORCE_MINUTES = [30, 60, 120, 240, 480];

const srmClone = (o) => JSON.parse(JSON.stringify(o));
const srmToMin = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return h * 60 + m; };
const srmToHHMM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;
function srmGet(obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
function srmSet(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  keys.slice(0, -1).forEach((k, i) => { if (o[k] == null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(keys[i + 1]) ? [] : {}; o = o[k]; });
  if (value === undefined) delete o[keys[keys.length - 1]]; else o[keys[keys.length - 1]] = value;
}

// The text of a refusal of the router or of the validation, with the action and the period it is about.
function srmErrorText(hass, err, list) {
  const t = (k, v) => srmT(hass, k, v);
  let ctx = {};
  try { ctx = JSON.parse(err?.message || '{}') || {}; } catch (_e) { ctx = { message: err?.message }; }
  const code = err?.code || 'router_error';
  const key = `err_${code}`;
  const other = ctx.other != null && list?.[ctx.other] ? list[ctx.other].title : ctx.other;
  let text = SRM_I18N.en[key] ? t(key, { ...ctx, other, field: ctx.field ? t(`f_${ctx.field}`) : '', message: ctx.message || err?.message || '' }) : `${code}: ${err?.message || ''}`;
  if (ctx.period != null) text = `${t('period_n', { n: ctx.period + 1 })} : ${text}`;
  if (ctx.action != null && list?.[ctx.action]) text = `« ${list[ctx.action].title} » — ${text}`;
  return text;
}

function srmNewAction(snap, list) {
  const used = list.filter((a) => a.output?.type === 'gpio').map((a) => a.output.gpio);
  const pin = (snap.edit?.gpio_pins || []).find((p) => !used.includes(p));
  return {
    index: null, title: '', mode: 'on_off', kind: 'relay', active: true,
    output: pin != null ? { type: 'gpio', gpio: pin, on_level: 1 } : { type: 'remote', host: '', port: 80, order_on: '', order_off: '' },
    repeat_s: 240, delay_s: 0, force_opening: 100, pid: { kp: 10, ki: 10, kd: 10, enabled: false },
    periods: [{ start: '00:00', end: '24:00', type: 'route', on_below_w: 0, off_above_w: 100 }],
  };
}

// Editing works on the whole list of actions (the router takes them all at once); ``pos`` is the one shown.
class SrmEditor {
  constructor(panel, snap, pos, isNew) {
    this.panel = panel;
    this.hass = panel._hass;
    this.snap = snap;
    this.list = srmClone(snap.config.actions || []);
    if (isNew) this.list.push(srmNewAction(snap, this.list));
    this.pos = isNew ? this.list.length - 1 : pos;
    this.isNew = isNew;
    this.saving = false;
    this.error = '';
  }
  get a() { return this.list[this.pos]; }
  t(k, v) { return srmT(this.hass, k, v); }

  render() {
    const host = this.panel.shadowRoot.getElementById('overlay');
    if (!host) return;
    const a = this.a;
    const t = (k, v) => this.t(k, v);
    const cfg = this.snap.config;
    const expert = !!cfg.router?.expert_mode;
    const triac = this.pos === 0;
    const kind = triac ? 'triac' : 'relay';
    const sel = (path, opts, cur, re = true) => `<select data-f="${path}" ${re ? 'data-re' : ''}>${opts.map(([v, l]) => `<option value="${srmEsc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${srmEsc(l)}</option>`).join('')}</select>`;
    const num = (path, v, min, max, unit = '') => `<span class="inl"><input type="number" data-f="${path}" data-t="int" value="${v ?? ''}" ${min != null ? `min="${min}"` : ''} ${max != null ? `max="${max}"` : ''}>${unit ? `<span class="u">${unit}</span>` : ''}</span>`;
    const txt = (path, v, ph = '') => `<input type="text" data-f="${path}" value="${srmEsc(v ?? '')}" placeholder="${srmEsc(ph)}">`;
    const field = (label, body, hint = '') => `<label class="fld"><span class="lb">${srmEsc(label)}</span>${body}${hint ? `<span class="hint">${srmEsc(hint)}</span>` : ''}</label>`;

    let o = `<div class="dlg" role="dialog" aria-modal="true"><div class="dlg-head"><h2>${srmEsc(this.isNew ? t('ed_new_action') : t('ed_edit_action', { name: a.title }))}</h2>
      <button class="round plain" data-act="close" aria-label="${srmEsc(t('cancel'))}">${srmIcon('close', 18)}</button></div><div class="dlg-body">`;
    o += `<div class="row2">${field(t('f_title'), txt('title', a.title))}${field(t('mode'), sel('mode', SRM_MODES[kind].map((m) => [m, t(`mode_${m}`)]), a.mode))}</div>`;

    if (!triac) {
      const out = a.output || {};
      o += `<h4>${srmEsc(t('output'))}</h4><div class="row2">${field(t('ed_output_type'), sel('output.type', [['gpio', t('ed_output_gpio')], ['remote', t('ed_output_remote')]], out.type || 'gpio'))}`;
      if (out.type === 'remote') {
        o += `${field(t('ed_host'), txt('output.host', out.host, '192.168.1.70'))}</div><div class="row2">${field('Port', num('output.port', out.port ?? 80, 1, 65535))}</div>
          <div class="row2">${field(t('f_repeat_s'), num('repeat_s', a.repeat_s, 0, null, 's'), t('ed_repeat_hint'))}${field(t('f_delay_s'), num('delay_s', a.delay_s, 0, null, 's'), t('ed_delay_hint'))}</div>
          <div class="row2">${field(t('ed_order_on'), txt('output.order_on', out.order_on, '/relay/0?turn=on'))}${field(t('ed_order_off'), txt('output.order_off', out.order_off, '/relay/0?turn=off'))}</div>`;
      } else {
        const pins = [...new Set([...(this.snap.edit?.gpio_pins || []), ...(out.gpio != null ? [out.gpio] : [])])].sort((x, y) => x - y);
        o += `${field('GPIO', `<select data-f="output.gpio" data-t="int">${pins.map((p) => `<option value="${p}" ${p === out.gpio ? 'selected' : ''}>GPIO ${p}</option>`).join('')}</select>`)}</div>
          <div class="row2">${field(t('ed_level'), sel('output.on_level', [[1, t('ed_level_high')], [0, t('ed_level_low')]], out.on_level ?? 1, false).replace('data-f', 'data-t="int" data-f'))}${field(t('f_delay_s'), num('delay_s', a.delay_s, 0, null, 's'), t('ed_delay_hint'))}</div>`;
      }
    }
    if (!['on_off', 'inactive'].includes(a.mode)) {
      o += `<h4>${srmEsc(t('pid'))}</h4><div class="row4">${field('Kp', num('pid.kp', a.pid?.kp, 0, 100))}${field('Ki', num('pid.ki', a.pid?.ki, 0, 100))}${field('Kd', num('pid.kd', a.pid?.kd, 0, 100))}
        ${field(t('f_force_opening'), num('force_opening', a.force_opening, 0, 100, '%'))}</div>
        <label class="chk"><input type="checkbox" data-f="pid.enabled" data-t="bool" ${a.pid?.enabled ? 'checked' : ''}>${srmEsc(t('ed_pid_on'))}</label>`;
    }

    o += `<h4>${srmEsc(t('schedule'))}</h4><div id="preview">${srmTimeline(this.hass, { ...a, periods: this._spans() }, true)}</div><div class="plist">`;
    const spans = this._spans();
    const temps = cfg.temperatures || [];
    const others = this.list.map((x, i) => ({ ...x, i })).filter((x) => x.i !== this.pos && x.index != null);
    a.periods.forEach((p, i) => {
      const last = i === a.periods.length - 1;
      const c = p.conditions || {};
      let params = '';
      if (p.type === 'on') params = field(t('f_on_opening'), num(`periods.${i}.on_opening`, p.on_opening ?? 100, 0, 100, '%'));
      if (p.type === 'route' && a.mode === 'on_off') params = field(t('f_on_below_w'), num(`periods.${i}.on_below_w`, p.on_below_w ?? 0, null, null, 'W')) + field(t('f_off_above_w'), num(`periods.${i}.off_above_w`, p.off_above_w ?? 100, null, null, 'W'));
      else if (p.type === 'route') params = field(t('f_threshold_w'), num(`periods.${i}.threshold_w`, p.threshold_w ?? 0, null, null, 'W')) + field(t('f_max_opening'), num(`periods.${i}.max_opening`, p.max_opening ?? 100, 0, 100, '%'));
      let cond = '';
      if (expert && temps.length) {
        cond += `<div class="crow"><span class="lb">${srmEsc(t('ed_cond_temp'))}</span>${sel(`periods.${i}.conditions.temperature.channel`, [['', '—'], ...temps.map((s) => [s.channel, s.name])], c.temperature?.channel ?? '').replace('data-f', 'data-t="intornull" data-f')}`;
        if (c.temperature) cond += `<span class="inl">T ≥ <input type="number" step="0.1" data-f="periods.${i}.conditions.temperature.min" data-t="float" value="${c.temperature.min ?? ''}">°</span><span class="inl">T ≤ <input type="number" step="0.1" data-f="periods.${i}.conditions.temperature.max" data-t="float" value="${c.temperature.max ?? ''}">°</span>`;
        cond += '</div>';
      }
      if (expert && others.length) {
        cond += `<div class="crow"><span class="lb">${srmEsc(t('ed_cond_action'))}</span>${sel(`periods.${i}.conditions.action.action`, [['', '—'], ...others.map((x) => [x.index, x.title])], c.action?.action ?? '').replace('data-f', 'data-t="intornull" data-f')}`;
        if (c.action) {
          cond += `<span class="inl">${srmEsc(t('ed_opened_min'))} <input type="time" data-f="periods.${i}.conditions.action.hours_min" value="${c.action.hours_min || ''}"></span>
            <span class="inl">${srmEsc(t('ed_opened_max'))} <input type="time" data-f="periods.${i}.conditions.action.hours_max" value="${c.action.hours_max || ''}"></span>
            <span class="inl">${srmEsc(t('ed_off_below'))} <input type="number" min="0" max="100" data-f="periods.${i}.conditions.action.off_below" data-t="int" value="${c.action.off_below ?? ''}">%</span>
            <span class="inl">${srmEsc(t('ed_on_above'))} <input type="number" min="0" max="100" data-f="periods.${i}.conditions.action.on_above" data-t="int" value="${c.action.on_above ?? ''}">%</span>`;
        }
        cond += '</div>';
      }
      const tariffs = c.tariffs || SRM_TARIFFS;
      cond += `<div class="crow"><span class="lb">${srmEsc(t('tariff'))}</span>${SRM_TARIFFS.map((x) => `<label class="chk"><input type="checkbox" data-tariff="${x}" data-i="${i}" ${tariffs.includes(x) ? 'checked' : ''}>${srmEsc(t(`tariff_${x}`))}</label>`).join('')}</div>`;
      const nCond = ['temperature', 'action', 'tariffs'].filter((k) => c[k]).length;
      o += `<div class="prow"><div class="phead"><span class="dot" style="background:${SRM_PERIOD_COLOUR[p.type]}"></span>
          <span class="ptime">${spans[i].start} – ${last ? '24:00' : `<input type="time" data-f="periods.${i}.end" data-re value="${p.end}">`}</span>
          ${sel(`periods.${i}.type`, ['none', 'off', 'on', 'route'].map((x) => [x, t(`type_${x}`)]), p.type)}
          ${a.periods.length > 1 ? `<button class="round plain sm" data-act="del-period" data-i="${i}" title="${srmEsc(t('ed_del_period'))}">${srmIcon('trash-can-outline', 16)}</button>` : ''}</div>
        ${params ? `<div class="pparams">${params}</div>` : ''}
        <details ${nCond ? 'open' : ''}><summary>${srmEsc(t('ed_conditions'))}${nCond ? ` (${nCond})` : ''}</summary>${cond}</details></div>`;
    });
    o += '</div>';
    if (a.periods.length < 8) o += `<button class="btn" data-act="add-period">${srmIcon('plus', 16)}${srmEsc(t('ed_add_period'))}</button>`;
    o += `</div><div class="dlg-foot">${this.error ? `<div class="err">${srmEsc(this.error)}</div>` : ''}
      ${!triac && !this.isNew ? `<button class="btn danger" data-act="delete" ${this.saving ? 'disabled' : ''}>${srmIcon('trash-can-outline', 16)}${srmEsc(t('ed_delete'))}</button>` : ''}
      <span class="grow"></span><button class="btn" data-act="close">${srmEsc(t('cancel'))}</button>
      <button class="btn primary" data-act="save" ${this.saving ? 'disabled' : ''}>${srmIcon(this.saving ? 'timer-sand' : 'check', 16)}${srmEsc(t(this.saving ? 'ed_saving' : 'ed_save'))}</button></div></div>`;
    host.innerHTML = `<div class="backdrop">${o}</div>`;
    host.classList.add('open');
    if (!this._bound) this._bind(host);
  }

  // Start and end of each period, the last one ending at 24:00.
  _spans() {
    const ps = this.a.periods;
    return ps.map((p, i) => {
      const start = i === 0 ? '00:00' : ps[i - 1].end;
      const end = i === ps.length - 1 ? '24:00' : p.end;
      return { ...p, start, end, start_h: srmToMin(start) / 60, end_h: srmToMin(end) / 60 };
    });
  }

  _bind(host) {
    this._bound = true;
    host.addEventListener('change', (e) => this._onChange(e));
    host.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const act = b.dataset.act;
      if (act === 'close') this.close();
      if (act === 'save') this.save();
      if (act === 'delete') this.remove();
      if (act === 'add-period') this._addPeriod();
      if (act === 'del-period') this._delPeriod(Number(b.dataset.i));
    });
    host.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); });
  }

  _onChange(e) {
    const el = e.target;
    const a = this.a;
    if (el.dataset.tariff) {
      const i = Number(el.dataset.i);
      const cur = new Set(srmGet(a, `periods.${i}.conditions.tariffs`) || SRM_TARIFFS);
      if (el.checked) cur.add(el.dataset.tariff); else cur.delete(el.dataset.tariff);
      srmSet(a, `periods.${i}.conditions.tariffs`, cur.size === SRM_TARIFFS.length ? undefined : SRM_TARIFFS.filter((x) => cur.has(x)));
      return;
    }
    const path = el.dataset.f;
    if (!path) return;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    const kind = el.dataset.t;
    if (kind === 'int') v = v === '' ? null : Number.isNaN(Number(v)) ? v : Number(v);
    if (kind === 'float') v = v === '' ? null : Number(v);
    if (kind === 'intornull') v = v === '' ? null : Number(v);
    if (path === 'output.type') {
      a.output = v === 'remote' ? { type: 'remote', host: '', port: 80, order_on: '', order_off: '' } : srmNewAction(this.snap, this.list.filter((x) => x !== a)).output;
      if (a.output.type !== v) a.output = { type: 'gpio', gpio: null, on_level: 1 };
      a.kind = v === 'remote' ? 'remote' : 'relay';
    } else if (/conditions\.(temperature\.channel|action\.action)$/.test(path) && v == null) {
      srmSet(a, path.replace(/\.(channel|action)$/, ''), undefined);
    } else {
      srmSet(a, path, v);
    }
    if (el.hasAttribute('data-re')) this.render();
    else {
      const prev = this.panel.shadowRoot.getElementById('preview');
      if (prev) prev.innerHTML = srmTimeline(this.hass, { ...a, periods: this._spans() }, true);
    }
  }

  // A new period takes the second half of the last one, as the router's page does.
  _addPeriod() {
    const ps = this.a.periods;
    const lastStart = ps.length > 1 ? srmToMin(ps[ps.length - 2].end) : 0;
    const mid = Math.floor((lastStart + 24 * 60) / 2 / 15) * 15;
    if (mid <= lastStart) return;
    ps[ps.length - 1].end = srmToHHMM(mid);
    ps.push({ ...srmClone(ps[ps.length - 1]), end: '24:00', conditions: undefined });
    this.render();
  }

  _delPeriod(i) {
    this.a.periods.splice(i, 1);
    this.render();
  }

  close() {
    const host = this.panel.shadowRoot.getElementById('overlay');
    if (host) { host.innerHTML = ''; host.classList.remove('open'); }
    this.panel._editor = null;
  }

  async _send(list, confirmKey) {
    if (!window.confirm(this.t(confirmKey))) return;
    this.saving = true;
    this.error = '';
    this.render();
    try {
      const res = await this.hass.callWS({ type: 'solar_router_manager/save_actions', entry_id: this.snap.entry_id, actions: list });
      this.close();
      this.panel._toast(this.t(res?.transport === 'none' ? 'toast_nothing' : res?.transport === 'mqtt' ? 'toast_saved_mqtt' : 'toast_saved_http'));
    } catch (err) {
      this.saving = false;
      this.error = srmErrorText(this.hass, err, list);
      this.render();
    }
  }

  save() {
    this.a.periods = this._spans().map(({ start, start_h, end_h, ...p }) => p);
    this._send(this.list, 'confirm_save');
  }

  remove() {
    this._send(this.list.filter((_x, i) => i !== this.pos), 'confirm_delete');
  }
}

// ── Rules (administrators) ───────────────────────────────────────────────────
// Home Assistant's own condition editor (ha-selector) is only loaded by some of its pages: load it
// through the configuration panel, as custom cards do. Without it, a simpler editor is used.
let srmHaSelector = null;
let srmHaStrings = null;
// The condition editor and its "add a condition" dialog take their texts from the configuration
// panel's translations (and the integrations' condition names): load them, or they show empty.
function srmLoadHaStrings(hass) {
  if (!srmHaStrings) {
    srmHaStrings = Promise.all([
      hass?.loadFragmentTranslation?.('config'),
      hass?.loadBackendTranslation?.('conditions'),
      hass?.loadBackendTranslation?.('title'),
    ].map((p) => Promise.resolve(p).catch(() => null)));
  }
  return srmHaStrings;
}
function srmLoadHaSelector(hass) {
  const strings = srmLoadHaStrings(hass);
  if (customElements.get('ha-selector')) return strings.then(() => true);
  if (srmHaSelector) return srmHaSelector;
  const load = (async () => {
    await customElements.whenDefined('partial-panel-resolver');
    const ppr = document.createElement('partial-panel-resolver');
    ppr.hass = { panels: [{ url_path: 'tmp', component_name: 'config' }] };
    ppr._updateRoutes();
    await ppr.routerOptions.routes.tmp.load();
    await customElements.whenDefined('ha-panel-config');
    const cpr = document.createElement('ha-panel-config');
    await cpr.routerOptions.routes.automation.load();
    await customElements.whenDefined('ha-selector');
    return true;
  })().catch(() => false);
  srmHaSelector = Promise.race([Promise.all([load, strings]).then(([ok]) => ok), new Promise((r) => setTimeout(() => r(false), 6000))])
    .then((ok) => ok && !!customElements.get('ha-selector'));
  return srmHaSelector;
}

function srmEntityName(hass, id) {
  return hass?.states?.[id]?.attributes?.friendly_name || id;
}
// A short text for conditions, e.g. "Battery > 94 and after 10:00".
function srmCondText(hass, conds) {
  const t = (k, v) => srmT(hass, k, v);
  const one = (c) => {
    if (!c || typeof c !== 'object') return String(c);
    const ids = [].concat(c.entity_id || []);
    const who = ids.map((id) => srmEntityName(hass, id)).join(', ');
    const unit = ids.length === 1 ? (hass?.states?.[ids[0]]?.attributes?.unit_of_measurement || '') : '';
    switch (c.condition) {
      case 'numeric_state': {
        const p = [];
        if (c.above != null) p.push(`${who} > ${c.above}${unit ? ` ${unit}` : ''}`);
        if (c.below != null) p.push(`${who} < ${c.below}${unit ? ` ${unit}` : ''}`);
        return p.join(t('cond_and')) || who;
      }
      case 'state': return `${who} = ${[].concat(c.state).join(' / ')}`;
      case 'time': return [c.after ? t('cond_after', { t: c.after }) : '', c.before ? t('cond_before', { t: c.before }) : ''].filter(Boolean).join(' ') || 'time';
      case 'sun': return t('cond_sun');
      case 'template': return t('cond_template');
      case 'and': return `(${(c.conditions || []).map(one).join(t('cond_and'))})`;
      case 'or': return `(${(c.conditions || []).map(one).join(t('cond_or'))})`;
      case 'not': return `${t('cond_not')}(${(c.conditions || []).map(one).join(t('cond_and'))})`;
      default: return t('cond_other', { c: c.condition || '?' });
    }
  };
  const list = [].concat(conds || []);
  return list.length ? list.map(one).join(t('cond_and')) : t('cond_none');
}
function srmRuleChangeText(hass, d) {
  const t = (k, v) => srmT(hass, k, v);
  const parts = [];
  if (d.action_mode) parts.push(`${t('rule_mode')} ${t(`mode_${d.action_mode}`)}`);
  if (d.period) {
    const v = [];
    if (d.threshold_w != null) v.push(`${t('f_threshold_w')} ${d.threshold_w} W`);
    if (d.max_opening != null) v.push(`${t('f_max_opening')} ${d.max_opening} %`);
    if (d.off_above_w != null) v.push(`${t('f_off_above_w')} ${d.off_above_w} W`);
    parts.push(`${t('period_n', { n: d.period })} : ${v.join(', ')}`);
  }
  return parts.join(' · ');
}

// A single "entity above / below / is value" condition, editable without Home Assistant's editor.
function srmSimpleCond(conds) {
  const list = conds || [];
  if (!list.length) return { entity: '', op: 'above', value: '' };
  if (list.length !== 1) return null;
  const c = list[0];
  if (typeof c.entity_id !== 'string' && !(Array.isArray(c.entity_id) && c.entity_id.length === 1)) return null;
  const entity = [].concat(c.entity_id)[0];
  const extra = Object.keys(c).filter((k) => !['condition', 'entity_id', 'above', 'below', 'state'].includes(k));
  if (extra.length) return null;
  if (c.condition === 'numeric_state' && (c.above != null) !== (c.below != null)) return { entity, op: c.above != null ? 'above' : 'below', value: c.above ?? c.below };
  if (c.condition === 'state' && typeof c.state === 'string') return { entity, op: 'is', value: c.state };
  return null;
}
function srmFromSimple(x) {
  if (!x.entity || x.value === '' || x.value == null) return [];
  if (x.op === 'is') return [{ condition: 'state', entity_id: x.entity, state: String(x.value) }];
  const n = Number(x.value);
  return [{ condition: 'numeric_state', entity_id: x.entity, [x.op]: Number.isNaN(n) ? x.value : n }];
}

class SrmRuleEditor {
  updateHass(hass) {
    this.hass = hass;
    this.selectors.forEach((el) => { el.hass = hass; });
  }
  constructor(panel, snap, rule) {
    this.panel = panel;
    this.hass = panel._hass;
    this.snap = snap;
    this.rule = rule;
    const actions = (snap.config.actions || []).filter((a) => a.present !== false);
    this.data = rule ? srmClone(rule.data) : { name: '', action: actions.find((a) => a.active)?.title || actions[0]?.title || '', conditions: [], restore: true };
    this.data.name = rule ? rule.name : '';
    this.saving = false;
    this.error = '';
    this.haReady = false;
    this.json = {};  // condition key -> text being typed, when shown as JSON
    this.selectors = [];
    srmLoadHaSelector(this.hass).then((ok) => { if (ok && this.panel._editor === this) { this.haReady = true; this.render(); } });
  }
  t(k, v) { return srmT(this.hass, k, v); }
  get action() {
    const acts = this.snap.config.actions || [];
    const w = String(this.data.action || '').toLowerCase();
    return acts.find((a) => a.title.toLowerCase() === w) || acts.find((a) => String(a.index) === w);
  }

  render() {
    const host = this.panel.shadowRoot.getElementById('overlay');
    if (!host) return;
    const t = (k, v) => this.t(k, v);
    const d = this.data;
    const a = this.action;
    const kind = a && a.index === 0 ? 'triac' : 'relay';
    const field = (label, body, hint = '') => `<label class="fld"><span class="lb">${srmEsc(label)}</span>${body}${hint ? `<span class="hint">${srmEsc(hint)}</span>` : ''}</label>`;
    const opt = (v, l, cur) => `<option value="${srmEsc(v)}" ${String(cur ?? '') === String(v) ? 'selected' : ''}>${srmEsc(l)}</option>`;
    const acts = (this.snap.config.actions || []).filter((x) => x.present !== false);
    const period = a?.periods?.[Number(d.period) - 1];
    const mode = d.action_mode || a?.mode;
    const onOff = mode === 'on_off';
    const cur = (key) => (period && period[key] != null ? t('rule_current', { v: period[key] }) : '');
    const num = (key, label, unit, min, max) => field(label, `<span class="inl"><input type="number" data-r="${key}" value="${d[key] ?? ''}" ${min != null ? `min="${min}"` : ''} ${max != null ? `max="${max}"` : ''} placeholder="${srmEsc(cur(key === 'threshold_w' && onOff ? 'on_below_w' : key))}"><span class="u">${unit}</span></span>`);

    let o = `<div class="dlg" role="dialog" aria-modal="true"><div class="dlg-head"><h2>${srmEsc(this.rule ? t('rule_edit', { name: this.rule.name }) : t('rule_new'))}</h2>
      <button class="round plain" data-act="close" aria-label="${srmEsc(t('cancel'))}">${srmIcon('close', 18)}</button></div><div class="dlg-body">`;
    o += `<div class="row2">${field(t('rule_name'), `<input type="text" data-r="name" value="${srmEsc(d.name || '')}">`)}
      ${field(t('rule_action'), `<select data-r="action" data-re>${acts.map((x) => opt(x.title, x.title, a?.title)).join('')}</select>`)}</div>`;
    o += `<h4>${srmEsc(t('rule_when'))}</h4><div class="cbox" id="cond-conditions"></div>`;
    o += `<h4>${srmEsc(t('rule_until'))}</h4><div class="cbox" id="cond-end_conditions"></div><span class="hint">${srmEsc(t('rule_until_hint'))}</span>`;
    o += `<h4>${srmEsc(t('rule_change'))}</h4><div class="row2">
      ${field(t('rule_mode'), `<select data-r="action_mode" data-re>${opt('', t('rule_keep_mode'), d.action_mode)}${SRM_MODES[kind].map((m) => opt(m, t(`mode_${m}`), d.action_mode)).join('')}</select>`)}
      ${field(t('rule_period'), `<select data-r="period" data-re>${opt('', t('rule_no_period'), d.period)}${(a?.periods || []).map((p, i) => opt(i + 1, `${t('period_n', { n: i + 1 })} · ${p.start}–${p.end} · ${t(`type_${p.type}`)}`, d.period)).join('')}</select>`)}</div>`;
    if (d.period) {
      o += `<div class="row2">${onOff
        ? num('threshold_w', t('f_on_below_w'), 'W') + num('off_above_w', t('f_off_above_w'), 'W')
        : num('threshold_w', t('f_threshold_w'), 'W') + num('max_opening', t('f_max_opening'), '%', 0, 100)}</div>`;
    }
    o += `<label class="chk"><input type="checkbox" data-r="restore" ${d.restore !== false ? 'checked' : ''}>${srmEsc(t('rule_restore'))}</label>`;
    o += `</div><div class="dlg-foot">${this.error ? `<div class="err">${srmEsc(this.error)}</div>` : ''}
      ${this.rule ? `<button class="btn danger" data-act="delete" ${this.saving ? 'disabled' : ''}>${srmIcon('trash-can-outline', 16)}${srmEsc(t('rule_delete'))}</button>` : ''}
      <span class="grow"></span><button class="btn" data-act="close">${srmEsc(t('cancel'))}</button>
      <button class="btn primary" data-act="save" ${this.saving ? 'disabled' : ''}>${srmIcon(this.saving ? 'timer-sand' : 'check', 16)}${srmEsc(t(this.saving ? 'ed_saving' : 'ed_save'))}</button></div></div>`;
    host.innerHTML = `<div class="backdrop">${o}</div>`;
    host.classList.add('open');
    this.selectors = [];
    this._mountConditions(host, 'conditions');
    this._mountConditions(host, 'end_conditions');
    if (!this._bound) this._bind(host);
  }

  _mountConditions(host, key) {
    const box = host.querySelector(`#cond-${key}`);
    if (!box) return;
    const t = (k, v) => this.t(k, v);
    if (this.haReady) {
      const el = document.createElement('ha-selector');
      el.hass = this.panel._hass;
      el.selector = { condition: {} };
      this.selectors.push(el);
      el.value = this.data[key] || [];
      // A controlled element: it shows what it is given, so give it back what it asks for.
      el.addEventListener('value-changed', (e) => {
        e.stopPropagation();
        const value = e.detail?.value;
        if (value != null && !Array.isArray(value)) return;  // an inner field's event, not the list
        this.data[key] = value || [];
        el.value = this.data[key];
      });
      box.appendChild(el);
      return;
    }
    const simple = this.json[key] == null ? srmSimpleCond(this.data[key]) : null;
    if (simple) {
      const ids = Object.keys(this.hass?.states || {}).sort();
      box.innerHTML = `<div class="row2"><label class="fld"><span class="lb">${srmEsc(t('cond_entity'))}</span>
          <input type="text" list="srm-entities" data-c="${key}" data-k="entity" value="${srmEsc(simple.entity)}" placeholder="sensor.…"></label>
        <label class="fld"><span class="lb">&nbsp;</span><select data-c="${key}" data-k="op">${['above', 'below', 'is'].map((x) => `<option value="${x}" ${simple.op === x ? 'selected' : ''}>${srmEsc(t(`cond_${x}`))}</option>`).join('')}</select></label>
        <label class="fld"><span class="lb">${srmEsc(t('cond_value'))}</span><input type="text" data-c="${key}" data-k="value" value="${srmEsc(simple.value ?? '')}"></label></div>
        <datalist id="srm-entities">${ids.map((id) => `<option value="${srmEsc(id)}">${srmEsc(srmEntityName(this.hass, id))}</option>`).join('')}</datalist>`;
      box._simple = simple;
      return;
    }
    const text = this.json[key] ?? JSON.stringify(this.data[key] || [], null, 2);
    box.innerHTML = `<span class="hint">${srmEsc(t('cond_json_hint'))}</span><textarea data-json="${key}">${srmEsc(text)}</textarea>`;
  }

  _bind(host) {
    this._bound = true;
    host.addEventListener('change', (e) => this._onChange(e));
    host.addEventListener('input', (e) => { if (e.target.dataset.json || e.target.dataset.c) this._onChange(e); });
    host.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      if (b.dataset.act === 'close') this.close();
      if (b.dataset.act === 'save') this.save();
      if (b.dataset.act === 'delete') { this.close(); this.panel._deleteRule(this.rule.id); }
    });
    host.addEventListener('keydown', (e) => { if (e.key === 'Escape' && e.target.tagName !== 'TEXTAREA') this.close(); });
  }

  _onChange(e) {
    const el = e.target;
    const d = this.data;
    if (el.dataset.json) {
      const key = el.dataset.json;
      this.json[key] = el.value;
      try { const v = JSON.parse(el.value || '[]'); d[key] = Array.isArray(v) ? v : [v]; this.error = ''; } catch (_e) { this.error = this.t('cond_json_bad'); }
      return;
    }
    if (el.dataset.c) {
      const box = el.closest('.cbox');
      box._simple[el.dataset.k] = el.value;
      d[el.dataset.c] = srmFromSimple(box._simple);
      return;
    }
    const key = el.dataset.r;
    if (!key) return;
    if (key === 'restore') d.restore = el.checked;
    else if (['threshold_w', 'max_opening', 'off_above_w', 'period'].includes(key)) d[key] = el.value === '' ? null : Number(el.value);
    else d[key] = el.value;
    if (key === 'action') { d.period = null; d.action_mode = null; }
    // Only the thresholds that fit the mode are kept.
    const onOff = (d.action_mode || this.action?.mode) === 'on_off';
    if (onOff) d.max_opening = null; else d.off_above_w = null;
    if (!d.period) { d.threshold_w = null; d.max_opening = null; d.off_above_w = null; }
    if (el.hasAttribute('data-re')) this.render();
  }

  close() {
    const host = this.panel.shadowRoot.getElementById('overlay');
    if (host) { host.innerHTML = ''; host.classList.remove('open'); }
    this.panel._editor = null;
  }

  async save() {
    if (this.error === this.t('cond_json_bad')) { this.render(); return; }
    this.saving = true;
    this.error = '';
    this.render();
    const msg = { type: 'solar_router_manager/save_rule', entry_id: this.snap.entry_id, rule: this.data };
    if (this.rule) msg.rule_id = this.rule.id;
    try {
      await this.hass.callWS(msg);
      this.close();
      this.panel._toast(this.t('toast_rule_saved'));
    } catch (err) {
      this.saving = false;
      this.error = srmErrorText(this.hass, err, this.snap.config.actions);
      this.render();
    }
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
