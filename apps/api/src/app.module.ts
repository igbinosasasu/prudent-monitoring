import { Module, type DynamicModule } from "@nestjs/common";
import { CommoditiesModule } from "./commodities/commodities.module";
import type { AppConfig } from "./config";
import { CoreModule } from "./core.module";
import { HealthModule } from "./health/health.module";
import { MarketModule } from "./market/market.module";
import { MeModule } from "./me/me.module";
import { OrganisationsModule } from "./organisations/organisations.module";
import { PortfolioModule } from "./portfolio/portfolio.module";
import { RepaymentsModule } from "./repayments/repayments.module";
import { ReportsModule } from "./reports/reports.module";
import { RisksModule } from "./risks/risks.module";
import { TransactionsModule } from "./transactions/transactions.module";

@Module({})
export class AppModule {
  // The configuration is passed in rather than read here, so main.ts can fail
  // fast on a bad .env and Nestia can build the app without one.
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        CoreModule.forRoot(config),
        HealthModule,
        MeModule,
        OrganisationsModule,
        CommoditiesModule,
        TransactionsModule,
        ReportsModule,
        RepaymentsModule,
        RisksModule,
        PortfolioModule,
        MarketModule,
      ],
    };
  }
}
