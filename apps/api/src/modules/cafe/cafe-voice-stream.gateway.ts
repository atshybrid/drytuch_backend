import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import type { JwtPayload } from '@gumasta/types';
import { CafeVoiceBillingService } from './cafe-voice-billing.service';
import {
  CafeVoiceGeminiLiveService,
  GeminiLiveSession,
} from './cafe-voice-gemini-live.service';
import { CafeVoiceAliasAiService } from './cafe-voice-alias-ai.service';

type VoiceSocketData = {
  userId: string;
  tenantId: string;
  voiceSessionId?: string;
  menuHint?: string;
  live?: GeminiLiveSession;
};

type UtterancePayload = {
  sessionId: string;
  commandId: string;
  audioBase64?: string;
  mimeType?: string;
  menuHint?: string;
  transcript?: string;
  hasPendingCandidates?: boolean;
};

@WebSocketGateway({
  namespace: '/cafe-voice',
  cors: { origin: '*' },
  transports: ['websocket', 'polling'],
})
export class CafeVoiceStreamGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(CafeVoiceStreamGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly voiceBilling: CafeVoiceBillingService,
    private readonly geminiLive: CafeVoiceGeminiLiveService,
    private readonly voiceAliasAi: CafeVoiceAliasAiService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const auth = client.handshake.auth as { token?: string; tenantId?: string };
      const token = auth?.token?.trim();
      if (!token) throw new UnauthorizedException('Missing token');
      const payload = await this.jwt.verifyAsync<JwtPayload>(token);
      const tenantId = auth?.tenantId?.trim() || payload.tenantId;
      if (!tenantId) throw new UnauthorizedException('Missing tenant');
      if (!payload.sub) throw new UnauthorizedException('Invalid token');
      (client.data as VoiceSocketData) = {
        userId: payload.sub,
        tenantId,
      };
      this.logger.debug(`Voice stream connected ${client.id} tenant=${tenantId}`);
    } catch (e) {
      this.logger.warn(`Voice stream rejected: ${e instanceof Error ? e.message : e}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    const data = client.data as VoiceSocketData;
    data.live?.close();
    this.logger.debug(`Voice stream disconnected ${client.id}`);
  }

  @SubscribeMessage('session:bind')
  async bindSession(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { sessionId: string; menuHint?: string },
  ) {
    const data = client.data as VoiceSocketData;
    data.voiceSessionId = body.sessionId;
    data.menuHint = body.menuHint?.slice(0, 480) ?? '';
    return { ok: true };
  }

  @SubscribeMessage('live:start')
  async liveStart(@ConnectedSocket() client: Socket) {
    const data = client.data as VoiceSocketData;
    if (!this.geminiLive.isEnabled()) {
      return { ok: false, reason: 'live_disabled' };
    }
    data.live?.close();
    try {
      const industryCtx = await this.voiceAliasAi.getTenantVoiceContext(data.tenantId);
      const live = await this.geminiLive.openSession(
        data.menuHint ?? '',
        {
          onPartialTranscript: (text) => {
            client.emit('transcript:partial', { text });
          },
        },
        industryCtx,
      );
      data.live = live;
      return { ok: true };
    } catch (e) {
      return {
        ok: false,
        reason: e instanceof Error ? e.message : 'live_start_failed',
      };
    }
  }

  @SubscribeMessage('pcm:chunk')
  pcmChunk(@ConnectedSocket() client: Socket, @MessageBody() body: { pcmBase64: string }) {
    const data = client.data as VoiceSocketData;
    if (!data.live) return { ok: false, reason: 'no_live_session' };
    data.live.pushPcmBase64(body.pcmBase64?.trim() ?? '');
    return { ok: true };
  }

  @SubscribeMessage('pcm:finish')
  async pcmFinish(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { commandId: string; hasPendingCandidates?: boolean },
  ) {
    const data = client.data as VoiceSocketData;
    const sessionId = data.voiceSessionId;
    if (!sessionId) return { error: 'session_not_bound' };
    if (!data.live) return { error: 'no_live_session' };

    const transcript = await data.live.finish();
    data.live = undefined;

    if (!transcript?.trim()) {
      return {
        transcript: '',
        ignored: true,
        reason: 'no_speech',
        sttReason: 'no_speech',
      };
    }

    try {
      const result = await this.voiceBilling.processUtterance(data.tenantId, data.userId, {
        sessionId,
        commandId: body.commandId,
        transcript,
        menuHint: data.menuHint,
        hasPendingCandidates: Boolean(body.hasPendingCandidates),
      });
      return result;
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'utterance_failed' };
    }
  }

  @SubscribeMessage('utterance')
  async onUtterance(@ConnectedSocket() client: Socket, @MessageBody() body: UtterancePayload) {
    const data = client.data as VoiceSocketData;
    const sessionId = body.sessionId || data.voiceSessionId;
    if (!sessionId) return { error: 'session_not_bound' };

    try {
      return await this.voiceBilling.processUtterance(data.tenantId, data.userId, {
        sessionId,
        commandId: body.commandId,
        audioBase64: body.audioBase64,
        mimeType: body.mimeType,
        transcript: body.transcript,
        menuHint: body.menuHint ?? data.menuHint,
        hasPendingCandidates: Boolean(body.hasPendingCandidates),
      });
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'utterance_failed' };
    }
  }
}
