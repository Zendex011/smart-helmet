/**
 * EmergencyPanel.jsx
 * ==================
 * Full-screen overlay with 10-second countdown.
 * If rider doesn't cancel within 10s → auto-confirms crash.
 */

import React, { useState, useEffect, useRef } from 'react'
import { crashApi } from '../services/api'

const CANCEL_WINDOW = 10  // seconds

export default function EmergencyPanel({ crash, onClose }) {
    const [timeLeft, setTimeLeft] = useState(CANCEL_WINDOW)
    const [status, setStatus] = useState('counting')  // counting | confirmed | cancelled
    const [resolving, setResolving] = useState(false)
    const intervalRef = useRef(null)

    const severityColor = crash?.severity === 'HIGH' ? '#FF4444'
        : crash?.severity === 'MEDIUM' ? '#FF8C00'
            : '#22C55E'

    // Countdown timer
    useEffect(() => {
        if (!crash || status !== 'counting') return

        intervalRef.current = setInterval(() => {
            setTimeLeft(prev => {
                if (prev <= 1) {
                    clearInterval(intervalRef.current)
                    handleAutoConfirm()
                    return 0
                }
                return prev - 1
            })
        }, 1000)

        return () => clearInterval(intervalRef.current)
    }, [crash, status])

    async function handleAutoConfirm() {
        setStatus('confirmed')
        // Call resolve endpoint to mark as ALERTED
        try {
            await crashApi.resolveEvent(crash.event_id, 'RESOLVED')
        } catch (err) {
            console.error('[EmergencyPanel] auto-confirm error:', err)
        }
    }

    async function handleCancel() {
        if (resolving) return
        clearInterval(intervalRef.current)
        setResolving(true)
        try {
            const res = await fetch(`/api/crash/event/${crash.event_id}/cancel`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ device_id: crash.device_id }),
            })
            const data = await res.json()
            if (data.success) {
                setStatus('cancelled')
                setTimeout(onClose, 1500)
            } else {
                // Window already expired on backend
                setStatus('confirmed')
            }
        } catch (err) {
            console.error('[EmergencyPanel] cancel error:', err)
        } finally {
            setResolving(false)
        }
    }

    if (!crash) return null

    // Progress bar width
    const progress = (timeLeft / CANCEL_WINDOW) * 100

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md">
            <div
                className="w-full max-w-lg bg-helmet-surface border-2 rounded-2xl p-8 slide-up"
                style={{ borderColor: severityColor }}
            >

                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                        <div
                            className="w-4 h-4 rounded-full pulse-high"
                            style={{ background: severityColor }}
                        />
                        <h2 className="font-display text-xl tracking-widest" style={{ color: severityColor }}>
                            {status === 'cancelled' ? 'ALERT CANCELLED'
                                : status === 'confirmed' ? 'ALERT CONFIRMED'
                                    : 'CRASH DETECTED'}
                        </h2>
                    </div>
                    {status !== 'counting' && (
                        <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
                            ✕
                        </button>
                    )}
                </div>

                {/* Countdown ring + timer — only while counting */}
                {status === 'counting' && (
                    <div className="flex flex-col items-center mb-6">
                        {/* Circular countdown */}
                        <div className="relative w-24 h-24 mb-3">
                            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
                                {/* Background ring */}
                                <circle
                                    cx="48" cy="48" r="40"
                                    fill="none"
                                    stroke="#1E2128"
                                    strokeWidth="6"
                                />
                                {/* Progress ring */}
                                <circle
                                    cx="48" cy="48" r="40"
                                    fill="none"
                                    stroke={severityColor}
                                    strokeWidth="6"
                                    strokeLinecap="round"
                                    strokeDasharray={`${2 * Math.PI * 40}`}
                                    strokeDashoffset={`${2 * Math.PI * 40 * (1 - progress / 100)}`}
                                    style={{ transition: 'stroke-dashoffset 1s linear' }}
                                />
                            </svg>
                            {/* Number in centre */}
                            <div className="absolute inset-0 flex items-center justify-center">
                                <span
                                    className="font-display text-3xl font-medium"
                                    style={{ color: severityColor }}
                                >
                                    {timeLeft}
                                </span>
                            </div>
                        </div>
                        <p className="font-display text-xs text-gray-500 tracking-widest">
                            SECONDS TO CANCEL
                        </p>
                        {/* Linear progress bar */}
                        <div className="w-full h-1 bg-helmet-muted rounded-full mt-3 overflow-hidden">
                            <div
                                className="h-full rounded-full"
                                style={{
                                    width: `${progress}%`,
                                    background: severityColor,
                                    transition: 'width 1s linear',
                                }}
                            />
                        </div>
                    </div>
                )}

                {/* Confirmed state */}
                {status === 'confirmed' && (
                    <div className="flex flex-col items-center mb-6 py-4">
                        <div className="w-16 h-16 rounded-full border-2 border-red-500 flex items-center justify-center mb-3">
                            <span className="font-display text-2xl text-red-500">!</span>
                        </div>
                        <p className="font-display text-sm text-red-400 tracking-widest">EMERGENCY CONTACTS NOTIFIED</p>
                        <p className="text-xs text-gray-500 mt-1">Alert has been sent</p>
                    </div>
                )}

                {/* Cancelled state */}
                {status === 'cancelled' && (
                    <div className="flex flex-col items-center mb-6 py-4">
                        <div className="w-16 h-16 rounded-full border-2 border-green-500 flex items-center justify-center mb-3">
                            <span className="font-display text-2xl text-green-400">✓</span>
                        </div>
                        <p className="font-display text-sm text-green-400 tracking-widest">ALERT CANCELLED</p>
                        <p className="text-xs text-gray-500 mt-1">Marked as false alarm</p>
                    </div>
                )}

                {/* Crash info */}
                <div className="space-y-4">
                    <div>
                        <p className="font-display text-xs text-gray-500 tracking-widest mb-1">RIDER / DEVICE</p>
                        <p className="text-2xl font-medium text-white">{crash.rider_name || crash.device_id}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <p className="font-display text-xs text-gray-500 tracking-widest mb-1">SEVERITY</p>
                            <p className="font-display text-lg" style={{ color: severityColor }}>{crash.severity}</p>
                        </div>
                        <div>
                            <p className="font-display text-xs text-gray-500 tracking-widest mb-1">CONFIDENCE</p>
                            <p className="font-display text-lg text-white">
                                {crash.confidence ? (crash.confidence * 100).toFixed(1) + '%' : '—'}
                            </p>
                        </div>
                    </div>

                    <div className="p-4 bg-helmet-bg rounded-xl border border-helmet-border">
                        <p className="font-display text-xs text-gray-500 tracking-widest mb-3 text-center">
                            LOCATION
                        </p>
                        <div className="flex justify-around text-center">
                            <div>
                                <p className="text-xs text-gray-600 mb-0.5">LATITUDE</p>
                                <p className="font-display text-sm text-accent">{crash.latitude?.toFixed(6) ?? '—'}</p>
                            </div>
                            <div className="w-px bg-helmet-border" />
                            <div>
                                <p className="text-xs text-gray-600 mb-0.5">LONGITUDE</p>
                                <p className="font-display text-sm text-accent">{crash.longitude?.toFixed(6) ?? '—'}</p>
                            </div>
                        </div>
                    </div>

                    {/* Action buttons — only during countdown */}
                    {status === 'counting' && (
                        <div className="flex gap-4 pt-2">
                            <button
                                onClick={handleCancel}
                                disabled={resolving}
                                className="flex-1 py-4 rounded-xl font-display text-sm tracking-widest
                           border-2 transition-colors disabled:opacity-40"
                                style={{ borderColor: severityColor, color: severityColor }}
                            >
                                {resolving ? 'CANCELLING...' : 'FALSE ALARM — CANCEL'}
                            </button>
                            <button
                                onClick={handleAutoConfirm}
                                disabled={resolving}
                                className="flex-1 py-4 rounded-xl font-display text-sm tracking-widest
                           bg-white text-black hover:bg-gray-200 transition-colors
                           disabled:opacity-40"
                            >
                                CONFIRM NOW
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}