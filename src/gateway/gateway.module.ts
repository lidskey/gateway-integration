import { Module } from '@nestjs/common';
import { GatewayClient } from './gateway.client.js';
import { PaymentSimulator } from './payment-simulator.js';

@Module({
  providers: [GatewayClient, PaymentSimulator],
  exports: [GatewayClient, PaymentSimulator],
})
export class GatewayModule {}
