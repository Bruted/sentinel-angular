import { DOCUMENT } from '@angular/common';
import {
  Component,
  ElementRef,
  EventEmitter,
  Inject,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  Renderer2,
  SimpleChanges,
  ViewEncapsulation,
} from '@angular/core';
import { DEFAULT_BASE_URL, loadSentinelScript } from './loader';

/** Shape of the `sentinel:solved` CustomEvent dispatched by the widget. */
interface SentinelSolvedDetail {
  token: string;
}

/**
 * `<redeyed-sentinel-captcha>` renders a Redeyed Sentinel CAPTCHA widget.
 *
 * Usage (standalone):
 *   import { SentinelCaptchaComponent } from '@redeyed_/sentinel-angular';
 *
 *   @Component({
 *     standalone: true,
 *     imports: [SentinelCaptchaComponent],
 *     template: `<redeyed-sentinel-captcha
 *                  [siteKey]="key" (verify)="onVerify($event)"></redeyed-sentinel-captcha>`,
 *   })
 *
 * The widget runs entirely in the browser. When the human check passes it
 * dispatches a bubbling `sentinel:solved` DOM event whose `detail.token` is a
 * single-use verification token. Forward that token to YOUR server and verify
 * it with the Sentinel API (never expose your Secret Key to the client):
 *
 *   POST {baseUrl}/sentinel/siteverify
 *   Body:   { "secret": "<SECRET KEY>", "response": "<token>" }  (optional "remoteip")
 *   Success when `success === true` (response also carries `outcome`, `score`).
 *
 * Both keys come from the Redeyed Lab → Sentinel → Sites; the Secret Key is
 * shown once and stays server-side.
 */
@Component({
  selector: 'redeyed-sentinel-captcha',
  standalone: true,
  // The Sentinel script controls this element's internals, so we render an
  // empty host and let the widget populate the injected <div>.
  template: '',
  encapsulation: ViewEncapsulation.None,
})
export class SentinelCaptchaComponent
  implements OnInit, OnChanges, OnDestroy
{
  /** Public site key from https://redeyed.com/developers. Required. */
  @Input() siteKey!: string;

  /** Optional widget variant (maps to `data-widget`). */
  @Input() widget?: string;

  /** Optional theme, e.g. "light" | "dark" (maps to `data-theme`). */
  @Input() theme?: string;

  /** Optional colour scheme (maps to `data-scheme`). */
  @Input() scheme?: string;

  /** Optional widget width, e.g. "full" | "100%" | "340px" (maps to `data-width`). */
  @Input() width?: string;

  /**
   * Optional challenge difficulty: "easy" | "medium" | "hard" | "max" or 1-6
   * (maps to `data-difficulty`). Only raises difficulty above the adaptive
   * baseline — a risky visitor is always challenged hard regardless.
   */
  @Input() difficulty?: string | number;

  /**
   * Optional number of verification steps, 1-7 (maps to `data-widget-steps`).
   * Paid plans only. A floor, like difficulty: it can raise the count above
   * the adaptive baseline, never lower it.
   */
  @Input() widgetSteps?: number;

  /** Override the Sentinel host. Defaults to https://redeyed.com. */
  @Input() baseUrl: string = DEFAULT_BASE_URL;

  /** Emits the verification token when the user solves the CAPTCHA. */
  @Output() verify = new EventEmitter<string>();

  /** Emits an Error if the Sentinel script fails to load. */
  @Output() error = new EventEmitter<Error>();

  /** The widget host <div class="sentinel-captcha">. */
  private widgetEl: HTMLDivElement | null = null;

  /** Stored so we can detach it on destroy. */
  private readonly onSolved = (event: Event): void => {
    const detail = (event as CustomEvent<SentinelSolvedDetail>).detail;
    const token = detail?.token;
    if (typeof token === 'string' && token.length > 0) {
      this.verify.emit(token);
    }
  };

  /** Listener disposer returned by Renderer2.listen. */
  private unlisten: (() => void) | null = null;

  constructor(
    private readonly host: ElementRef<HTMLElement>,
    private readonly renderer: Renderer2,
    @Inject(DOCUMENT) private readonly doc: Document,
  ) {}

  ngOnInit(): void {
    // Required input guard: render nothing + warn.
    if (!this.siteKey) {
      // eslint-disable-next-line no-console
      console.warn(
        '[SentinelCaptcha] Missing required "siteKey" input. ' +
          'Get one at https://redeyed.com/developers',
      );
      return;
    }

    this.renderWidget();

    loadSentinelScript(this.doc, this.baseUrl).catch((err: Error) => {
      this.error.emit(err);
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Re-render the widget div if visual inputs change after init.
    if (!this.widgetEl) return;
    if (
      changes['siteKey'] ||
      changes['widget'] ||
      changes['theme'] ||
      changes['scheme'] ||
      changes['width'] ||
      changes['difficulty'] ||
      changes['widgetSteps']
    ) {
      this.renderWidget();
    }
  }

  ngOnDestroy(): void {
    if (this.unlisten) {
      this.unlisten();
      this.unlisten = null;
    }
    if (this.widgetEl) {
      this.renderer.removeChild(this.host.nativeElement, this.widgetEl);
      this.widgetEl = null;
    }
  }

  /** (Re)build the `<div class="sentinel-captcha">` inside the host element. */
  private renderWidget(): void {
    if (!this.siteKey) return;

    // Tear down a previous render (and its listener) before re-creating.
    if (this.unlisten) {
      this.unlisten();
      this.unlisten = null;
    }
    if (this.widgetEl) {
      this.renderer.removeChild(this.host.nativeElement, this.widgetEl);
      this.widgetEl = null;
    }

    const el = this.renderer.createElement('div') as HTMLDivElement;
    this.renderer.addClass(el, 'sentinel-captcha');
    this.renderer.setAttribute(el, 'data-sitekey', this.siteKey);
    if (this.widget) this.renderer.setAttribute(el, 'data-widget', this.widget);
    if (this.theme) this.renderer.setAttribute(el, 'data-theme', this.theme);
    if (this.scheme) this.renderer.setAttribute(el, 'data-scheme', this.scheme);
    if (this.width) this.renderer.setAttribute(el, 'data-width', this.width);
    if (this.difficulty != null && this.difficulty !== '') {
      this.renderer.setAttribute(el, 'data-difficulty', String(this.difficulty));
    }
    if (this.widgetSteps != null) {
      this.renderer.setAttribute(el, 'data-widget-steps', String(this.widgetSteps));
    }

    // The `sentinel:solved` event bubbles, so listening on the host is enough,
    // but we attach to the widget element for tighter scoping.
    this.unlisten = this.renderer.listen(el, 'sentinel:solved', this.onSolved);

    this.renderer.appendChild(this.host.nativeElement, el);
    this.widgetEl = el;
  }
}
