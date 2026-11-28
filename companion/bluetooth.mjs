// Wandee application protocol, not a factory ESP-MOSAICO service.
export const SERVICE = '8e7c0001-6c5d-4b33-9d9c-a1f2d3e4b501';
export const PROFILE = '8e7c0002-6c5d-4b33-9d9c-a1f2d3e4b501';
export const WRITE = '8e7c0003-6c5d-4b33-9d9c-a1f2d3e4b501';
export const RECEIPT = '8e7c0004-6c5d-4b33-9d9c-a1f2d3e4b501';
export function bluetoothSupport(nav = globalThis.navigator, secure = globalThis.isSecureContext) {
  if (!secure) return 'Bluetooth requires HTTPS or localhost.';
  if (!nav?.bluetooth?.requestDevice) return 'This browser does not provide Web Bluetooth. Use Chrome on Android or a supported desktop Chrome/Edge browser. Standard iPhone Safari is not supported.';
  return '';
}
export class WandeeBluetooth {
  constructor({ bluetooth = globalThis.navigator?.bluetooth, onChange = () => {}, timeout = 120000 } = {}) {
    this.bluetooth = bluetooth; this.onChange = onChange; this.timeout = timeout;
    this.device = null; this.writer = null; this.reader = null; this.receipt = null;
    this.connecting = false; this.pending = null; this.buffer = ''; this.decoder = new TextDecoder();
    this.onDisconnected = () => { this.writer = null; this.failPending('Bluetooth disconnected. Reconnect and send the itinerary again.'); this.onChange(); };
    this.onNotification = event => {
      this.buffer += this.decoder.decode(event.target.value, { stream: true });
      if (this.buffer.length > 8192) { this.buffer = ''; this.failPending('Invalid device receipt.'); return; }
      let end;
      while ((end = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, end); this.buffer = this.buffer.slice(end + 1);
        let ack; try { ack = JSON.parse(line); } catch { continue; }
        const pending = this.pending;
        if (!pending || ack.transferId !== pending.transferId || ack.revision !== pending.revision) continue;
        if (ack.type === 'error') { this.failPending('The device rejected this itinerary.'); continue; }
        if (ack.type !== 'ack' || !pending.acceptReceipt || ack.destination !== pending.destination) continue;
        this.receipt = { revision: ack.revision, destination: ack.destination, at: new Date().toISOString(), deviceName: this.device?.name || 'Wandee BLE device' };
        clearTimeout(pending.timer); this.pending = null; pending.resolve(this.receipt); this.onChange();
      }
    };
  }
  get connected() { return Boolean(this.device?.gatt?.connected && this.writer); }
  failPending(message) {
    if (!this.pending) return;
    const pending = this.pending; this.pending = null; clearTimeout(pending.timer); pending.reject(new Error(message));
  }
  disconnect() {
    this.failPending('Bluetooth disconnected. Reconnect and send the itinerary again.');
    this.reader?.removeEventListener('characteristicvaluechanged', this.onNotification);
    this.device?.removeEventListener('gattserverdisconnected', this.onDisconnected);
    this.device?.gatt?.disconnect(); this.writer = null; this.reader = null; this.device = null;
    this.buffer = ''; this.decoder = new TextDecoder(); this.onChange();
  }
  async connect() {
    if (this.connecting || this.pending) throw new Error('Wait for the current Bluetooth operation to finish.');
    if (!this.bluetooth?.requestDevice) throw new Error('Web Bluetooth is not available in this browser.');
    this.disconnect(); this.receipt = null; this.connecting = true; this.onChange();
    try {
      // Must be called directly from a user click; no automatic pairing on page load.
      this.device = await this.bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] });
      this.device.addEventListener('gattserverdisconnected', this.onDisconnected);
      const server = await this.device.gatt.connect();
      const service = await server.getPrimaryService(SERVICE);
      const profileChar = await service.getCharacteristic(PROFILE);
      const profile = JSON.parse(new TextDecoder().decode(await profileChar.readValue()));
      if (profile.protocol !== 'wandee-trip-v1') throw new Error('This device does not implement the Wandee itinerary protocol.');
      const writer = await service.getCharacteristic(WRITE);
      if (!writer.properties.write) throw new Error('The Wandee itinerary write characteristic is unavailable.');
      this.reader = await service.getCharacteristic(RECEIPT);
      this.reader.addEventListener('characteristicvaluechanged', this.onNotification);
      await this.reader.startNotifications();
      if (!this.device.gatt.connected) throw new Error('Device disconnected during setup.');
      this.writer = writer;
      this.chunkBytes = Number.isInteger(profile.chunkBytes) ? Math.max(20, Math.min(512, profile.chunkBytes)) : 20;
    } catch (error) {
      this.disconnect();
      if (error.name === 'NotFoundError') throw new Error('No compatible device selected. Enable Wandee BLE advertising on the device and try again.');
      throw error;
    } finally { this.connecting = false; this.onChange(); }
  }
  async sendTrip(trip) {
    if (!this.connected) throw new Error('Connect a compatible Wandee Bluetooth device first.');
    if (this.pending) throw new Error('An itinerary is already being sent.');
    const transferId = crypto.randomUUID();
    const bytes = new TextEncoder().encode(JSON.stringify({ type: 'trip', protocol: 'wandee-trip-v1', transferId, trip }) + '\n');
    if (bytes.length > 200000) throw new Error('This itinerary is too large for Bluetooth transfer.');
    const device = this.device, writer = this.writer;
    const acknowledgement = new Promise((resolve, reject) => {
      this.pending = { transferId, revision: trip.revision, destination: trip.destination, resolve, reject,
        timer: setTimeout(() => this.failPending('No device receipt arrived. Check the device and retry; receipt is not confirmed.'), this.timeout) };
    });
    // Attach rejection handling before awaiting writes (disconnect can happen during a write).
    acknowledgement.catch(() => {});
    // Reject hung GATT writes at the same deadline; an ACK does not bypass a write.
    const interrupted = acknowledgement.then(() => new Promise(() => {}));
    interrupted.catch(() => {});
    try {
      for (let offset = 0; offset < bytes.length; offset += this.chunkBytes) {
        if (!this.pending || !device.gatt.connected || this.device !== device) throw new Error('Bluetooth transfer interrupted. Retry after reconnecting.');
        this.pending.acceptReceipt = offset + this.chunkBytes >= bytes.length;
        await Promise.race([writer.writeValueWithResponse(bytes.slice(offset, offset + this.chunkBytes)), interrupted]);
      }
      return await acknowledgement;
    } catch (error) { this.failPending(error.message); throw error; }
  }
}
