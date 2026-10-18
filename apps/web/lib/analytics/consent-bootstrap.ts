/**
 * The one script that decides whether any third-party tag may run.
 *
 * Rendered inline in <head> before anything else (layout.tsx), it:
 *   1. sets Google Consent Mode v2 defaults to DENIED for every non-essential
 *      purpose before GTM can exist;
 *   2. installs a queue-only `window.fbq` stub. The GTM container
 *      (GTM-TBS6L6VM) still carries a Custom HTML Meta Pixel tag whose snippet
 *      starts `if (f.fbq) return;` — so it can no longer load Meta's script on
 *      its own. The stub also drops every `init`, `consent` and event call
 *      (`track*`) that does not come from this site's code — that tag fires on
 *      three triggers, i.e. up to three PageViews per load, and any other Meta
 *      tag in the container would double-count our events. This site's code is
 *      the single owner of the pixel; Meta's own internal calls still pass;
 *   3. exposes `window.__kjConsent.apply(choice)`, the only code path that loads
 *      GTM (analytics or marketing consent) and Meta's fbevents.js (marketing
 *      consent only), and that pushes the Consent Mode update;
 *   4. re-applies a stored choice (≤ 12 months old) on every page load, so a
 *      returning visitor's decision holds across visits without a re-prompt.
 *
 * Nothing loads for a visitor who has not chosen, or who chose essential only
 * ("basic" Consent Mode: no cookieless pings either).
 *
 * Kept as a plain-ES5 string so it runs before React and any bundle, and so the
 * exact shipped code is what the unit tests execute.
 */

export const CONSENT_STORAGE_KEY = 'kj_cookie_consent_v1';
/** A stored choice older than this is ignored and the banner asks again. */
export const CONSENT_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000;

export interface ConsentBootstrapConfig {
  gtmId: string | null;
  pixelId: string | null;
}

/** Only ids of the documented shape are interpolated into the script. */
function safeId(value: string | null, pattern: RegExp): string | null {
  return value && pattern.test(value) ? value : null;
}

export function consentBootstrapScript(config: ConsentBootstrapConfig): string {
  const cfg = JSON.stringify({
    gtm: safeId(config.gtmId, /^GTM-[A-Z0-9]{4,12}$/),
    pixel: safeId(config.pixelId, /^\d{6,20}$/),
    key: CONSENT_STORAGE_KEY,
    maxAge: CONSENT_MAX_AGE_MS,
  });
  return `(function(w,d,cfg){
if(w.__kjConsent)return;
w.dataLayer=w.dataLayer||[];
function gtag(){w.dataLayer.push(arguments);}
w.gtag=w.gtag||gtag;
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',functionality_storage:'granted',security_storage:'granted'});
gtag('set','ads_data_redaction',true);
var ours=false,inited={};
var owned={init:1,consent:1,track:1,trackCustom:1,trackSingle:1,trackSingleCustom:1};
var n=function(){var a=arguments,m=a[0];
if(!ours&&owned[m])return;
if(m==='init'){if(inited[a[1]])return;inited[a[1]]=1;}
if(n.callMethod){n.callMethod.apply(n,a);}else{n.queue.push(a);}};
n.push=n;n.loaded=true;n.version='2.0';n.queue=[];
w.fbq=n;if(!w._fbq)w._fbq=n;
function fb(){ours=true;try{n.apply(null,arguments);}finally{ours=false;}}
fb('consent','revoke');
function load(src,id){if(d.getElementById(id))return;var s=d.createElement('script');s.async=true;s.src=src;s.id=id;(d.head||d.documentElement).appendChild(s);}
var gtmOn=false,pixelOn=false,state=null;
function read(){try{var s=JSON.parse(w.localStorage.getItem(cfg.key)||'null');if(!s||typeof s!=='object')return null;var t=Date.parse(s.decidedAt);if(!(t>0)||Date.now()-t>cfg.maxAge)return null;return{analytics:s.analytics===true,marketing:s.marketing===true,decidedAt:s.decidedAt};}catch(e){return null;}}
function apply(c){var a=!!(c&&c.analytics),m=!!(c&&c.marketing);state={analytics:a,marketing:m};
gtag('consent','update',{analytics_storage:a?'granted':'denied',ad_storage:m?'granted':'denied',ad_user_data:m?'granted':'denied',ad_personalization:m?'granted':'denied'});
w.dataLayer.push({event:'consent_update',consent_analytics:a,consent_marketing:m});
if((a||m)&&!gtmOn&&cfg.gtm){gtmOn=true;w.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});load('https://www.googletagmanager.com/gtm.js?id='+cfg.gtm,'kj-gtm');}
if(m&&cfg.pixel){fb('consent','grant');if(!pixelOn){pixelOn=true;fb('init',cfg.pixel);fb('track','PageView');load('https://connect.facebook.net/en_US/fbevents.js','kj-fbevents');}}
else{fb('consent','revoke');}}
w.__kjConsent={apply:apply,read:read,
granted:function(p){return !!(state&&state[p]);},
track:function(){if(state&&state.marketing&&pixelOn)fb.apply(null,arguments);},
loaded:function(){return{gtm:gtmOn,pixel:pixelOn};}};
var stored=read();if(stored)apply(stored);
})(window,document,${cfg});`;
}

/** What the bootstrap exposes on window — the typed surface for app code. */
export interface KjConsentRuntime {
  apply(choice: { analytics: boolean; marketing: boolean }): void;
  read(): { analytics: boolean; marketing: boolean; decidedAt: string } | null;
  granted(purpose: 'analytics' | 'marketing'): boolean;
  /** fbq call that runs only with marketing consent and a loaded pixel. */
  track(...args: unknown[]): void;
  loaded(): { gtm: boolean; pixel: boolean };
}

export function consentRuntime(): KjConsentRuntime | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { __kjConsent?: KjConsentRuntime }).__kjConsent ?? null;
}
