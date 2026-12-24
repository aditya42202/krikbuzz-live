import { WebSocketServer } from 'ws'

export function attachWebSocketServer(server) {
  const wss = new WebSocketServer({ server, path: '/ws' })
  wss.on('connection', socket => {
    socket.send(JSON.stringify({ type: 'connection', status: 'connected', liveMatchData: false }))
  })
  return wss
}

export async function closeWebSocketServer(wss, server) {
  for (const socket of wss.clients) socket.terminate()
  if (!server.listening) {
    wss.close()
    return
  }
  await new Promise(resolve => wss.close(resolve))
}
