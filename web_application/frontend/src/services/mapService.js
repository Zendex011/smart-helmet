/**
 * Map Service
 * ===========
 * Place at: src/services/mapService.js
 *
 * All Leaflet-specific logic lives here — marker creation, icon
 * definitions, map config, coordinate helpers. Components just
 * call these functions and never import Leaflet directly.
 */

import L from 'leaflet'

// Fix Leaflet's broken default icon path in Vite builds
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
    iconRetinaUrl: markerIcon2x,
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
})


// ══════════════════════════════════════════════════════════════════════════════
// MAP CONFIG
// Default center: Chennai, Tamil Nadu (adjust to your test area)
// ══════════════════════════════════════════════════════════════════════════════

export const MAP_CONFIG = {
    defaultCenter: [13.0827, 80.2707],   // Chennai
    defaultZoom: 13,
    tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    tileAttribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}


// ══════════════════════════════════════════════════════════════════════════════
// SEVERITY CONFIG
// Single source of truth for colours and labels used across map + UI
// ══════════════════════════════════════════════════════════════════════════════

export const SEVERITY = {
    HIGH: {
        color: '#FF4444',
        bgColor: '#1A0A0A',
        label: 'HIGH',
        ringColor: 'rgba(255,68,68,0.35)',
        radius: 14,
    },
    MEDIUM: {
        color: '#FF8C00',
        bgColor: '#1A1000',
        label: 'MEDIUM',
        ringColor: 'rgba(255,140,0,0.35)',
        radius: 11,
    },
    LOW: {
        color: '#22C55E',
        bgColor: '#0A1A0A',
        label: 'LOW',
        ringColor: 'rgba(34,197,94,0.25)',
        radius: 9,
    },
}


// ══════════════════════════════════════════════════════════════════════════════
// ICON FACTORIES
// All icons are SVG-based so they look crisp and match the dark UI theme
// ══════════════════════════════════════════════════════════════════════════════

/**
 * createCrashIcon(severity)
 * Returns a Leaflet DivIcon for a crash event pin.
 * severity: 'HIGH' | 'MEDIUM' | 'LOW'
 */
export function createCrashIcon(severity = 'HIGH') {
    const s = SEVERITY[severity] || SEVERITY.HIGH

    const svg = `
    <svg width="32" height="40" viewBox="0 0 32 40" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="14" fill="${s.ringColor}" />
      <circle cx="16" cy="16" r="${s.radius}" fill="${s.color}" />
      <circle cx="16" cy="16" r="${s.radius - 4}" fill="${s.bgColor}" />
      <text x="16" y="21" text-anchor="middle"
            font-family="DM Mono, monospace" font-size="10"
            font-weight="500" fill="${s.color}">!</text>
      <line x1="16" y1="30" x2="16" y2="40"
            stroke="${s.color}" stroke-width="2" stroke-linecap="round"/>
    </svg>`

    return L.divIcon({
        html: svg,
        className: '',
        iconSize: [32, 40],
        iconAnchor: [16, 40],
        popupAnchor: [0, -42],
    })
}


/**
 * createRiderIcon()
 * Live GPS position of the helmet wearer.
 */
export function createRiderIcon() {
    const svg = `
    <svg width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg">
      <circle cx="14" cy="14" r="13" fill="rgba(232,255,71,0.15)" />
      <circle cx="14" cy="14" r="8"  fill="#E8FF47" />
      <circle cx="14" cy="14" r="4"  fill="#0A0C10" />
    </svg>`

    return L.divIcon({
        html: svg,
        className: '',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -16],
    })
}


/**
 * createHospitalIcon()
 */
export function createHospitalIcon() {
    const svg = `
    <svg width="30" height="30" viewBox="0 0 30 30" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="28" height="28" rx="6"
            fill="#0d1f2d" stroke="#378ADD" stroke-width="1.5"/>
      <rect x="13" y="7"  width="4" height="16" rx="1" fill="#378ADD"/>
      <rect x="7"  y="13" width="16" height="4"  rx="1" fill="#378ADD"/>
    </svg>`

    return L.divIcon({
        html: svg,
        className: '',
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -18],
    })
}


/**
 * createPoliceIcon()
 */
export function createPoliceIcon() {
    const svg = `
    <svg width="30" height="30" viewBox="0 0 30 30" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="28" height="28" rx="6"
            fill="#1a1030" stroke="#7F77DD" stroke-width="1.5"/>
      <text x="15" y="21" text-anchor="middle"
            font-family="DM Mono, monospace" font-size="14"
            font-weight="500" fill="#7F77DD">P</text>
    </svg>`

    return L.divIcon({
        html: svg,
        className: '',
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -18],
    })
}


// ══════════════════════════════════════════════════════════════════════════════
// POPUP BUILDERS
// Returns HTML strings for Leaflet popups — styled to match dark UI
// ══════════════════════════════════════════════════════════════════════════════

const popupBase = `
  font-family: 'IBM Plex Sans', sans-serif;
  font-size: 12px;
  color: #E2E4EA;
  min-width: 180px;
`

export function buildCrashPopup(event) {
    const s = SEVERITY[event.severity] || SEVERITY.LOW
    const time = event.timestamp
        ? new Date(event.timestamp).toLocaleString()
        : 'Unknown time'
    const rider = event.rider_name || event.device_id || 'Unknown'
    const conf = event.ml_confidence
        ? `${(event.ml_confidence * 100).toFixed(0)}%`
        : '—'

    return `
    <div style="${popupBase}">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;">
        <span style="
          background:${s.bgColor};
          color:${s.color};
          border:1px solid ${s.color};
          font-family:'DM Mono',monospace;
          font-size:10px;
          padding:2px 7px;
          border-radius:4px;
        ">${s.label}</span>
        <span style="color:#888;font-size:11px;">${time}</span>
      </div>
      <div style="margin-bottom:4px;"><b>${rider}</b></div>
      <div style="color:#888;">Confidence: <span style="color:#E2E4EA">${conf}</span></div>
      ${event.nearest_hospital
            ? `<div style="color:#888;margin-top:4px;">Hospital: <span style="color:#378ADD">${event.nearest_hospital}</span></div>`
            : ''}
      ${event.nearest_police
            ? `<div style="color:#888;">Police: <span style="color:#7F77DD">${event.nearest_police}</span></div>`
            : ''}
    </div>`
}

export function buildHospitalPopup(name) {
    return `<div style="${popupBase}">
    <span style="color:#378ADD;font-weight:600;">+ Hospital</span>
    <div style="margin-top:4px;">${name}</div>
  </div>`
}

export function buildPolicePopup(name) {
    return `<div style="${popupBase}">
    <span style="color:#7F77DD;font-weight:600;">P Police Station</span>
    <div style="margin-top:4px;">${name}</div>
  </div>`
}


// ══════════════════════════════════════════════════════════════════════════════
// COORDINATE HELPERS
// ══════════════════════════════════════════════════════════════════════════════

/**
 * isValidCoord(lat, lon)
 * Guards against null/undefined GPS values from the DB.
 */
export function isValidCoord(lat, lon) {
    return (
        lat != null && lon != null &&
        !isNaN(lat) && !isNaN(lon) &&
        lat >= -90 && lat <= 90 &&
        lon >= -180 && lon <= 180
    )
}

/**
 * eventsToMarkerData(events)
 * Filters crash events that have valid coordinates.
 */
export function eventsToMarkerData(events = []) {
    return events.filter(e => isValidCoord(e.latitude, e.longitude))
}