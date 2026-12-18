import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { CafeTvService } from './cafe-tv.service';

@WebSocketGateway({
  namespace: '/cafe-tv',
  cors: { origin: '*' },
})
export class CafeTvGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(CafeTvGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(private readonly tv: CafeTvService) {}

  handleConnection(client: Socket) {
    this.logger.debug(`TV client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`TV client disconnected: ${client.id}`);
  }

  @SubscribeMessage('join')
  async onJoin(client: Socket, slug: string) {
    const room = `cafe:${slug}`;
    await client.join(room);
    const payload = await this.tv.payloadForSlug(slug);
    if (payload) client.emit('update', payload);
    return { ok: true };
  }

  async broadcastSlug(slug: string) {
    const payload = await this.tv.payloadForSlug(slug);
    if (!payload) return;
    this.server.to(`cafe:${slug}`).emit('update', payload);
  }

  async broadcastTenant(tenantId: string) {
    const slug = await this.tv.slugForTenant(tenantId);
    if (slug) await this.broadcastSlug(slug);
  }
}
