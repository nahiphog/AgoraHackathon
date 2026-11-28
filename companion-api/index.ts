import agora from 'npm:agora-token@2.0.7';
import { createHandler } from './handler.mjs';

const { RtcTokenBuilder, RtcRole } = agora;
Deno.serve(createHandler({
  env: Deno.env.toObject(),
  rtcToken: (appId, certificate, channel, uid, ttl) =>
    RtcTokenBuilder.buildTokenWithUid(appId, certificate, channel, uid, RtcRole.PUBLISHER, ttl, ttl),
}));
