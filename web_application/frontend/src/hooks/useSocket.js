import { useEffect } from 'react'
import { socket } from '../services/socket'

/**
 * useSocket(event, handler)
 * Subscribes to a Socket.IO event and cleans up on unmount.
 *
 * Usage:
 *   useSocket('crash_alert', (data) => console.log(data))
 */
export function useSocket(event, handler) {
    useEffect(() => {
        socket.on(event, handler)
        return () => socket.off(event, handler)
    }, [event, handler])
}