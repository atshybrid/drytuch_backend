import { Module } from '@nestjs/common';
import { RbacController } from './rbac.controller';
import { RbacService } from './rbac.service';
import { RbacRepository } from './repositories/rbac.repository';

@Module({
  controllers: [RbacController],
  providers: [RbacService, RbacRepository],
  exports: [RbacService, RbacRepository],
})
export class RbacModule {}
