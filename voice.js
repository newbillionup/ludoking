// Bepul dawıslı chat: WebRTC mesh, signalizaciya Firebase arqalı (rooms/{rid}/rtc)
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

export class Voice {
  constructor(db, rid, me) {
    this.db = db; this.rid = rid; this.me = me;
    this.peers = new Map(); this.track = null; this.unsubs = []; this.audios = new Map(); this.enabled = false;
  }
  base(a, b) { const [x, y] = [a, b].sort(); return `rooms/${this.rid}/rtc/${x}_${y}`; }

  // online oyınshılar dizimi ózgergende shaqırıladı
  sync(onlineUids) {
    if (!window.RTCPeerConnection) return;
    for (const u of onlineUids) if (u !== this.me && !this.peers.has(u)) this.connect(u);
    for (const u of [...this.peers.keys()]) if (!onlineUids.includes(u)) this.drop(u);
  }

  connect(other) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const tr = pc.addTransceiver('audio', { direction: 'sendrecv' });
    if (this.track) tr.sender.replaceTrack(this.track);
    const path = this.base(this.me, other);
    const initiator = this.me < other;
    const mineC = initiator ? 'ca' : 'cb', theirC = initiator ? 'cb' : 'ca';
    const peer = { pc, tr, unsubs: [], gotRemote: false, pending: [] };
    this.peers.set(other, peer);

    pc.onicecandidate = e => { if (e.candidate) this.db.push(`${path}/${mineC}`, JSON.parse(JSON.stringify(e.candidate))); };
    pc.ontrack = e => {
      let a = this.audios.get(other);
      if (!a) { a = new Audio(); a.autoplay = true; a.playsInline = true; this.audios.set(other, a); document.body.appendChild(a); }
      a.srcObject = e.streams[0] || new MediaStream([e.track]);
      a.play().catch(() => {});
    };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this.drop(other); };

    const addCand = async c => { try { await pc.addIceCandidate(c); } catch {} };
    peer.unsubs.push(this.db.onChildAdded(`${path}/${theirC}`, (k, c) => { if (pc.remoteDescription) addCand(c); else peer.pending.push(c); }));
    const flush = () => { peer.pending.splice(0).forEach(addCand); };

    if (initiator) {
      (async () => {
        await this.db.del(path);
        const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
        await this.db.set(`${path}/offer`, { type: offer.type, sdp: offer.sdp });
        peer.unsubs.push(this.db.sub(`${path}/answer`, async ans => {
          if (ans && !pc.currentRemoteDescription) { await pc.setRemoteDescription(ans); flush(); }
        }));
      })();
    } else {
      peer.unsubs.push(this.db.sub(`${path}/offer`, async off => {
        if (!off || pc.currentRemoteDescription) return;
        await pc.setRemoteDescription(off); flush();
        const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
        await this.db.set(`${path}/answer`, { type: ans.type, sdp: ans.sdp });
      }));
    }
  }

  drop(u) {
    const p = this.peers.get(u); if (!p) return;
    p.unsubs.forEach(f => { try { f(); } catch {} }); try { p.pc.close(); } catch {}
    this.peers.delete(u);
    const a = this.audios.get(u); if (a) { a.srcObject = null; a.remove(); this.audios.delete(u); }
  }

  async setMic(on) {
    if (on && !this.track) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      this.track = stream.getAudioTracks()[0];
    }
    if (this.track) this.track.enabled = on;
    for (const p of this.peers.values()) p.tr.sender.replaceTrack(on ? this.track : null).catch(() => {});
    this.enabled = on;
    for (const a of this.audios.values()) a.play().catch(() => {});
  }

  resumeAudio() { for (const a of this.audios.values()) a.play().catch(() => {}); }
  destroy() { for (const u of [...this.peers.keys()]) this.drop(u); if (this.track) this.track.stop(); }
}
