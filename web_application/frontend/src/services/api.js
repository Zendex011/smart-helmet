/**
 * API Service Layer
 * =================
 */

import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '' // Proxy handles this if blank

const api = axios.create({
    baseURL: BASE_URL,
    timeout: 10000,
    headers: { 'Content-Type': 'application/json' },
})

api.interceptors.response.use(
    (response) => response.data,
    (error) => {
        const msg = error.response?.data?.error || error.response?.data?.message || error.message || 'Unknown error'
        console.error(`[api] ${error.config?.method?.toUpperCase()} ${error.config?.url} →`, msg)
        return Promise.reject(new Error(msg))
    }
)

export const crashApi = {
    getEvents(limit = 20) {
        return api.get('/api/crash/events', { params: { limit } })
    },
    getEvent(id) {
        return api.get(`/api/crash/event/${id}`)
    },
    getStats() {
        return api.get('/api/crash/stats')
    },
    resolveEvent(id, status = 'RESOLVED') {
        return api.post(`/api/crash/event/${id}/resolve`, { status })
    },
    simulateAlert(payload) {
        return api.post('/api/crash/alert', payload)
    },
}

export const healthApi = {
    ping() {
        return api.get('/api/health')
    },
}

import { useState, useEffect, useCallback } from 'react'

export function useFetch(apiFn, ...args) {
    const [data, setData] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)

    const fetchData = useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
            const result = await apiFn(...args)
            setData(result)
        } catch (err) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }, [apiFn, JSON.stringify(args)])

    useEffect(() => { fetchData() }, [fetchData])

    return { data, loading, error, refetch: fetchData }
}