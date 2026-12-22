import { WebSocketServer } from 'ws'

export function attachWebSocketServer(server) {
  const wss = new WebSocketServer({ server, path: '/ws' })
  wss.on('connection', socket => {
    socket.send(JSON.stringify({ type: 'connection', status: 'connected', liveMatchData: false }))
  })
  return wss
}
