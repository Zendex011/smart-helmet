import { io } from 'socket.io-client'

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000'

export const socket = io(SOCKET_URL, {
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 2000,
    transports: ['websocket', 'polling'],
})

if (import.meta.env.DEV) {

    socket.on('crash_alert', (d) => console.log('[socket] crash_alert:', d))
    socket.on('crash_update', (d) => console.log('[socket] crash_update:', d))
    socket.on('crash_resolved', (d) => console.log('[socket] crash_resolved:', d))
}