import test from 'node:test';
import assert from 'node:assert/strict';
import { WandeeBluetooth, bluetoothSupport, SERVICE, PROFILE, WRITE, RECEIPT } from './bluetooth.mjs';
import { sampleTrip } from './model.mjs';

function fixture({ protocol = 'wandee-trip-v1', respond = true, timeout = 1000 } = {}) {
  const device = new EventTarget(); device.name = 'Wandee test device';
  const notifications = new EventTarget(); notifications.startNotifications = async () => notifications;
  const sent = []; let bytes = [];
  function notify(value) {
    const data = new TextEncoder().encode(JSON.stringify(value) + '\n');
    for (let offset = 0; offset < data.length; offset += 7) {
      notifications.value = new DataView(data.slice(offset, offset + 7).buffer);
      notifications.dispatchEvent(new Event('characteristicvaluechanged'));
    }
  }
  const writer = { properties: { write: true }, async writeValueWithResponse(chunk) {
    assert.ok(chunk.length <= 20); bytes.push(...chunk);
    if (bytes.at(-1) === 10) {
      const envelope = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes))); bytes = []; sent.push(envelope);
      if (respond) notify({ type: 'ack', transferId: envelope.transferId, revision: envelope.trip.revision, destination: envelope.trip.destination });
    }
  } };
  device.gatt = { connected: false, async connect() { this.connected = true; return this; },
    disconnect() { this.connected = false; device.dispatchEvent(new Event('gattserverdisconnected')); },
    async getPrimaryService(id) { assert.equal(id, SERVICE); return { async getCharacteristic(uuid) {
      if (uuid === PROFILE) return { readValue: async () => new TextEncoder().encode(JSON.stringify({ protocol, chunkBytes: 20 })) };
      if (uuid === WRITE) return writer;
      if (uuid === RECEIPT) return notifications;
      throw new Error('Unknown characteristic');
    } }; }
  };
  const client = new WandeeBluetooth({ timeout, bluetooth: { async requestDevice(options) {
    assert.deepEqual(options, { filters: [{ services: [SERVICE] }] }); return device;
  } } });
  return { client, device, sent, notify };
}

test('Bluetooth requires secure context and supported API', () => {
  assert.match(bluetoothSupport({}, true), /does not provide/);
  assert.match(bluetoothSupport({}, false), /HTTPS/);
  assert.equal(bluetoothSupport({ bluetooth: { requestDevice() {} } }, true), '');
});
test('negotiates protocol and sends multibyte itinerary in chunks; only receipt confirms it', async () => {
  const { client, sent } = fixture(); await client.connect();
  const trip = sampleTrip(); trip.destination = '上海 🌏';
  assert.equal(client.receipt, null);
  const receipt = await client.sendTrip(trip);
  assert.deepEqual(sent[0].trip, trip); assert.equal(receipt.destination, trip.destination);
  assert.equal(receipt.revision, trip.revision); assert.ok(receipt.at);
  client.disconnect(); assert.equal(client.connected, false);
  await client.connect(); assert.equal(client.receipt, null); client.disconnect();
});
test('unsupported firmware and cancelled selection never connect', async () => {
  const { client } = fixture({ protocol: 'other' });
  await assert.rejects(client.connect(), /does not implement/); assert.equal(client.connected, false);
  await assert.rejects(client.sendTrip(sampleTrip()), /Connect/);
  const cancelled = new WandeeBluetooth({ bluetooth: { requestDevice: async () => { const e = new Error(); e.name = 'NotFoundError'; throw e; } } });
  await assert.rejects(cancelled.connect(), /No compatible device/); assert.equal(cancelled.connecting, false);
});
test('stale receipts and writes alone cannot confirm delivery; timeout permits retry', async () => {
  const { client, notify } = fixture({ respond: false, timeout: 30 }); await client.connect();
  const trip = sampleTrip(); const sending = client.sendTrip(trip);
  notify({ type: 'ack', transferId: 'stale', revision: trip.revision, destination: trip.destination });
  await assert.rejects(sending, /No device receipt/);
  assert.equal(client.receipt, null); assert.equal(client.pending, null);
  client.disconnect();
});
test('disconnect aborts transfer and overlapping sends are rejected', async () => {
  const { client, device } = fixture({ respond: false }); await client.connect();
  const sending = client.sendTrip(sampleTrip());
  await assert.rejects(client.sendTrip(sampleTrip()), /already being sent/);
  device.gatt.disconnect();
  await assert.rejects(sending, /disconnected|interrupted/);
  assert.equal(client.receipt, null); assert.equal(client.connected, false);
});
