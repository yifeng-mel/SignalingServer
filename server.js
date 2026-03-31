const WebSocket = require('ws');

const PORT = process.env.PORT || 3000;
const wss = new WebSocket.Server({ port: PORT });

let monitor = null; // iPhone 13
let viewer = null;  // iPhone 12

function send(ws, data) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

wss.on('connection', (ws) => {
  console.log('[+] Client connected');

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    switch (msg.type) {
      // ── 注册身份 ──────────────────────────────────────
      case 'register':
        if (msg.role === 'monitor') {
          if (monitor && monitor !== ws) monitor.close();
          monitor = ws;
          ws.role = 'monitor';
          console.log('[monitor] registered');
        } else if (msg.role === 'viewer') {
          if (viewer && viewer !== ws) viewer.close();
          viewer = ws;
          ws.role = 'viewer';
          console.log('[viewer] registered');
        }
        send(ws, { type: 'registered', role: msg.role });
        break;

      // ── 查看端 → 监控端：激活/停止摄像头 ─────────────
      case 'activate':
        console.log('[viewer] → activate → [monitor]');
        send(monitor, { type: 'activate' });
        break;

      case 'deactivate':
        console.log('[viewer] → deactivate → [monitor]');
        send(monitor, { type: 'deactivate' });
        break;

      // ── WebRTC 信令：Offer（monitor → viewer）─────────
      case 'offer':
        console.log('[monitor] → offer → [viewer]');
        send(viewer, { type: 'offer', sdp: msg.sdp });
        break;

      // ── WebRTC 信令：Answer（viewer → monitor）────────
      case 'answer':
        console.log('[viewer] → answer → [monitor]');
        send(monitor, { type: 'answer', sdp: msg.sdp });
        break;

      // ── ICE 候选转发 ──────────────────────────────────
      case 'ice-candidate':
        if (msg.target === 'viewer') {
          send(viewer, { type: 'ice-candidate', candidate: msg.candidate });
        } else if (msg.target === 'monitor') {
          send(monitor, { type: 'ice-candidate', candidate: msg.candidate });
        }
        break;
    }
  });

  ws.on('close', () => {
    if (ws === monitor) {
      console.log('[-] monitor disconnected');
      monitor = null;
      send(viewer, { type: 'monitor-disconnected' });
    } else if (ws === viewer) {
      console.log('[-] viewer disconnected');
      viewer = null;
      // 查看端断开时，自动停止监控端摄像头
      send(monitor, { type: 'deactivate' });
    }
  });

  ws.on('error', (err) => console.error('WS error:', err.message));
});

console.log(`Signaling server running on port ${PORT}`);
