import {
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';

export type BillPaidPayload = {
  billId: string;
  amount: number;
  utr?: string;
};

@WebSocketGateway({
  namespace: '/pos',
  cors: { origin: '*' },
})
export class PosGateway implements OnGatewayConnection {
  private readonly log = new Logger(PosGateway.name);

  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket) {
    this.log.debug(`POS socket connected ${client.id}`);
  }

  @SubscribeMessage('join')
  onJoin(client: Socket, payload: string | { billId?: string }) {
    const billId =
      typeof payload === 'string'
        ? payload
        : payload && typeof payload.billId === 'string'
          ? payload.billId
          : '';
    if (!billId.trim()) return { ok: false };
    void client.join(this.billRoom(billId.trim()));
    return { ok: true };
  }

  billRoom(billId: string) {
    return `bill:${billId}`;
  }

  emitBillPaid(billId: string, payload: BillPaidPayload) {
    if (!this.server) return;
    this.server.to(this.billRoom(billId)).emit('bill:paid', payload);
  }
}
