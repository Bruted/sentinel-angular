import { NgModule } from '@angular/core';
import { SentinelCaptchaComponent } from './sentinel-captcha.component';

/**
 * NgModule wrapper for consumers that are not yet using standalone components.
 *
 *   import { SentinelCaptchaModule } from '@redeyed_/sentinel-angular';
 *
 *   @NgModule({ imports: [SentinelCaptchaModule] })
 *   export class AppModule {}
 *
 * Standalone components are imported, then re-exported, so the directive is
 * available to any template in modules that import this one.
 */
@NgModule({
  imports: [SentinelCaptchaComponent],
  exports: [SentinelCaptchaComponent],
})
export class SentinelCaptchaModule {}
