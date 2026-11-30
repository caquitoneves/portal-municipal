import { Module, type DynamicModule } from "@nestjs/common";
import { API_ENV, type Env } from "./env.ts";
import { IdentityController } from "./modules/identity/identity.controller.ts";
import { OrgsController } from "./modules/orgs/orgs.controller.ts";
import { DatabaseService } from "./platform/db/database.service.ts";
import { HealthController } from "./health/health.controller.ts";

@Module({
  controllers: [HealthController, IdentityController, OrgsController],
})
export class AppModule {
  static configure(env: Env): DynamicModule {
    return {
      module: AppModule,
      providers: [{ provide: API_ENV, useValue: env }, DatabaseService],
    };
  }
}
