import { Module } from '@nestjs/common';
import { PerformanceController } from './performance.controller';
import { PerformanceService } from './performance.service';
import { PerformanceRepository } from './performance.repository';
import { CacheEngineService } from './engines/cache-engine.service';
import { QueueEngineService } from './engines/queue-engine.service';
import { MetricsEngineService } from './engines/metrics-engine.service';
import { HealthEngineService } from './engines/health-engine.service';
import { RateLimitEngineService } from './engines/rate-limit-engine.service';
import { BenchmarkEngineService } from './engines/benchmark-engine.service';
import { PerformanceJobsService } from './engines/performance-jobs.service';
import { BackgroundJobsRegistryService } from './engines/background-jobs-registry.service';
import { StructuredLoggerService } from './engines/structured-logger.service';
import { TraceEngineService } from './engines/trace-engine.service';
import { ErrorTrackerService } from './engines/error-tracker.service';
import { CapacityEngineService } from './engines/capacity-engine.service';
import { LoadTestEngineService } from './engines/load-test-engine.service';

@Module({
  controllers: [PerformanceController],
  providers: [
    PerformanceService,
    PerformanceRepository,
    CacheEngineService,
    QueueEngineService,
    MetricsEngineService,
    HealthEngineService,
    RateLimitEngineService,
    BenchmarkEngineService,
    PerformanceJobsService,
    BackgroundJobsRegistryService,
    StructuredLoggerService,
    TraceEngineService,
    ErrorTrackerService,
    CapacityEngineService,
    LoadTestEngineService,
  ],
  exports: [
    PerformanceService,
    CacheEngineService,
    MetricsEngineService,
    RateLimitEngineService,
    QueueEngineService,
    TraceEngineService,
    ErrorTrackerService,
    StructuredLoggerService,
    BackgroundJobsRegistryService,
  ],
})
export class PerformanceModule {}
