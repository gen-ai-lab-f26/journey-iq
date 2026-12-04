import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import express, { type Request, type Response } from 'express';
import compression from 'compression';
import helmet from 'helmet';
import type { DatabaseSync } from 'node:sqlite';
import { geminiProvider, type JourneyProvider } from './ai/provider.ts';
import { createApp } from './app.ts';
import { localhostRunOrigin, validateDemoDatabase, type DemoConfig } from './demo-files.ts';

const hour = 60 * 60 * 1000;
const keyFor = (token: string) => createHash('sha256').update(token).digest('hex');
type Session = { account: string; expires: number; touched: number; host: string };

function limiter(max: number, period: number) {
  const buckets = new Map<string,{count:number;end:number}>();
  return (key: string, now = Date.now())=>{
    if (buckets.size >= 512) {
      for(const [bucket,entry] of buckets) if(entry.end<=now) buckets.delete(bucket);
      if (buckets.size>=512 && !buckets.has(key)) return false;
    }
    let bucket=buckets.get(key);
    if(!bucket || bucket.end<=now) {
      bucket={count:0,end:now+period};
      buckets.set(key,bucket);
    }
    return ++bucket.count<=max;
  };
}

const accessPage = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">
<title>JourneyIQ Team Workspace</title><style>
body{margin:0;background:#f8f9fb;color:#202124;font:16px system-ui;display:grid;min-height:100vh;place-items:center}
main{width:min(88vw,26rem);box-sizing:border-box;background:white;padding:2rem;border:1px solid #e5e7eb;border-radius:1rem}
h1{margin:0}h1 span{color:#c2410c}p{color:#505764}
</style><main><h1>Journey<span>IQ</span></h1><p id="status" role="status">Use your private team access link.</p></main>
<script src="/team-access.js" defer></script></html>`;

const accessScript = `(async () => {
  const code = new URLSearchParams(location.hash.slice(1)).get('access');
  if (!code) return;
  history.replaceState(null, '', location.pathname + location.search);
  const status = document.getElementById('status');
  status.textContent = 'Opening Team Workspace…';
  try {
    const response = await fetch('/team-access', {
      method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({code})
    });
    if (!response.ok) throw new Error('Access unavailable');
    location.replace('/');
  } catch {
    status.textContent = 'This access link could not be used. Ask your teammate for a current link.';
  }
})();`;

export function createDemoApp(database:DatabaseSync, config:DemoConfig, buildDirectory:string, localPort=5173, provider: JourneyProvider = geminiProvider(process.env)) {
  validateDemoDatabase(database,config);
  const template=readFileSync(join(buildDirectory,'index.html'),'utf8');
  const index=template.replace('<html lang="en">','<html lang="en" data-shared-demo="true">');
  if (!/\/assets\/[^"']+\.js/.test(index) || !index.includes('data-shared-demo')) throw new Error('Build the production frontend before starting the demo.');
  const app=express();
  app.disable('x-powered-by');
  app.use(compression());
  app.use(helmet({referrerPolicy:{policy:'same-origin'},contentSecurityPolicy:{directives:{upgradeInsecureRequests:null}}}));
  const api=createApp(database,provider);
  const sessions=new Map<string,Session>();
  const attempts=limiter(8,15*60*1000);
  const allAttempts=limiter(25,15*60*1000);
  const apiLimit=limiter(240,60*1000);
  const aiLimit=limiter(6,60*1000);
  const allAiRequests=limiter(12,60*1000);
  const nodes=new Map(config.accounts.map(account=>[account.name,account]));
  const reject=(response:Response,status:number,code:string,message:string)=>response.status(status).json({ok:false,error:{code,message}});
  const parseAccess=express.json({limit:'1kb'});
  const appRoute=/^(?:\/|\/(?:customers|offerings|segments|journeys|campaigns|analytics|settings)(?:\/[\w.-]+)?)$/;
  const isApi=(request:Request)=>/^\/api(?:\/|$)/i.test(request.path);

  app.use((request,response,next)=>{
    response.set({'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'});
    const host=request.get('host')?.toLowerCase() ?? '';
    const forwarded=request.get('x-forwarded-proto');
    const local=request.socket.localPort===localPort && host===`127.0.0.1:${localPort}` &&
      !forwarded && !request.get('cf-connecting-ip');
    const edge=Boolean(config.edgeOriginHost) && host===config.edgeOriginHost;
    const remoteHost=config.edgeOriginHost ? edge : `https://${host}`===config.publicOrigin;
    const secure=request.socket.localPort!==localPort && Boolean(config.publicOrigin) &&
      remoteHost && forwarded==='https';
    if(!local && !secure) {reject(response,400,'INVALID_HOST','Use the HTTPS demo URL.');return;}
    const relayOrigin=`https://${request.get('x-forwarded-host') ?? ''}`;
    const validRelayOrigin=relayOrigin===config.ngrokOrigin || (config.publicOrigin && localhostRunOrigin.test(config.publicOrigin)
      && localhostRunOrigin.test(relayOrigin));
    const origin=secure && edge && config.publicEditing && validRelayOrigin ? relayOrigin : secure ? config.publicOrigin : `http://${host}`;
    if(!['GET','HEAD'].includes(request.method) && request.get('origin')!==origin) {
      reject(response,403,'INVALID_ORIGIN','Write requests must originate from the demo site.');return;
    }
    const cookie=edge && config.publicEditing ? '__Host-journeyiq_ai' : '__Host-journeyiq_team';
    const token=request.get('cookie')?.split(';').map(item=>item.trim()).find(item=>item.startsWith(cookie+'='))?.slice(cookie.length+1);
    const sessionKey=token && /^[\w-]{43}$/.test(token) ? keyFor(token) : undefined;
    const now=Date.now();
    const entry=sessionKey?sessions.get(sessionKey):undefined;
    let session: Session | undefined;
    if(entry && entry.host===origin && entry.expires>now && now-entry.touched<hour) {
      entry.touched=now;
      session=entry;
    } else if(sessionKey && entry?.host===origin) sessions.delete(sessionKey);
    if(config.edgeOriginHost && /^\/team-access(?:[/.]|$)/.test(request.path)) {
      reject(response,404,'NOT_FOUND','This endpoint does not exist.');return;
    }
    response.locals.demo={host:origin,secure,cookie,sessionKey,session,local,edge:secure && edge};
    next();
  });

  app.get('/team-access.js',(_request,response)=>response.type('js').send(accessScript));
  app.get('/api/ai/access',(_request,response)=>{
    const { local, edge, session }=response.locals.demo;
    if(!local && !edge && !session) {reject(response,401,'ACCESS_REQUIRED','Open the authorized workspace first.');return;}
    response.json({ok:true,data:{unlocked:Boolean(local || session || (edge && !config.publicEditing)),
      canUnlock:Boolean(edge && config.publicEditing && config.aiUnlockEnabled)}});
  });
  app.post(['/team-access','/api/ai/access'],(request,response,next)=>{
    if(!response.locals.demo.secure) {reject(response,404,'NOT_FOUND','This endpoint does not exist.');return;}
    if(request.path==='/api/ai/access' && !(response.locals.demo.edge && config.publicEditing && config.aiUnlockEnabled)) {
      reject(response,404,'NOT_FOUND','Gemini unlock is unavailable at this address.');return;
    }
    const client=request.get('cf-connecting-ip') ?? 'tunnel';
    if(!allAttempts('global') || !attempts(client)) {
      response.set('Retry-After','900');reject(response,429,'RATE_LIMITED','Try again later.');return;
    }
    if(!request.is('application/json')) {reject(response,415,'INVALID_INPUT','Use a team access link.');return;}
    parseAccess(request,response,error=>{
      if(error) {reject(response,error.status===413?413:400,'INVALID_INPUT','Invalid access request.');return;}
      next();
    });
  },(request,response)=>{
    const {host,cookie,sessionKey}=response.locals.demo;
    const code=request.body?.code;
    const parts=typeof code==='string' ? /^([a-z][a-z\d-]{2,31})\.([\w-]{43})$/.exec(code) : null;
    if(!parts) {reject(response,401,'ACCESS_REQUIRED','Enter your private access code.');return;}
    const account=nodes.get(parts[1]);
    const target=account??config.accounts[0];
    const matches=timingSafeEqual(scryptSync(parts[2],target.salt,64),Buffer.from(target.hash,'hex'));
    if(!account||!matches) {reject(response,401,'ACCESS_REQUIRED','This private access code is invalid.');return;}
    const now=Date.now();
    for (const [key,entry] of sessions) if(entry.expires<=now||now-entry.touched>=hour) sessions.delete(key);
    if(sessionKey) sessions.delete(sessionKey);
    if(sessions.size>=100) {reject(response,429,'SESSION_LIMIT','Too many active demo sessions.');return;}
    const token=randomBytes(32).toString('base64url');
    sessions.set(keyFor(token),{account:account.name,host,expires:now+8*hour,touched:now});
    response.cookie(cookie,token,{secure:true,httpOnly:true,sameSite:'strict',path:'/',maxAge:8*hour}).status(204).end();
  });
  app.use((request,response,next)=>{
    const {session,local,edge}=response.locals.demo;
    if(!session && !local && !edge) {
      if(isApi(request)) {reject(response,401,'ACCESS_REQUIRED','A current team access link is required.');return;}
      if (['GET','HEAD'].includes(request.method) && appRoute.test(request.path)) {
        response.type('html').send(accessPage);return;
      }
      response.status(404).end();return;
    }
    next();
  });
  app.post('/team-access/end',(_request,response)=>{
    const {sessionKey,cookie,secure}=response.locals.demo;
    if(!secure) {response.status(404).end();return;}
    sessions.delete(sessionKey);
    response.clearCookie(cookie,{secure:true,httpOnly:true,sameSite:'strict',path:'/'}).redirect(303,'/');
  });

  app.use((request,response,next)=>{
    if(!isApi(request)) {next();return;}
    const account=(response.locals.demo.session as Session | undefined)?.account ?? (response.locals.demo.edge ? 'email-tunnel' : 'local');
    const aiPath=/^\/api\/(?:ai(?:\/|$)|gemini(?:\/|$)|.*\/(?:generate|regenerate)(?:\/|$))/i.test(request.path);
    if(config.publicEditing && response.locals.demo.edge && !response.locals.demo.session && (aiPath || /^\/api\/(?:campaigns|workspace-preferences)(?:\/|$)/i.test(request.path)) && !['GET','HEAD'].includes(request.method)) {
      reject(response,403,config.aiUnlockEnabled ? 'AI_UNLOCK_REQUIRED' : 'AI_LOCAL_ONLY',
        config.aiUnlockEnabled ? 'Unlock Gemini with your private team code before changing journeys or campaigns.' : 'Gemini generation is available on the host Mac.');return;
    }
    if(!apiLimit(account) || (aiPath && (!aiLimit(account)||!allAiRequests('global')))) {
      response.set('Retry-After','60');reject(response,429,'RATE_LIMITED','Too many requests. Try again in one minute.');return;
    }
    api(request,response,next);
  });

  const assets=express.static(resolve(buildDirectory,'assets'),{
    index:false,redirect:false,dotfiles:'deny',cacheControl:false,
    setHeaders(response,file) {
      if (/-[\w-]{8}\.[\w]+$/.test(file)) response.setHeader('Cache-Control','public, max-age=31536000, immutable');
    },
  });
  app.use('/assets',(request,response,next)=>{
    if(!/^\/[\w.-]+\.(?:js|css|woff2?|png|jpe?g|webp|svg)$/i.test(request.path)) {response.status(404).end();return;}
    assets(request,response,next);
  });
  app.get(appRoute,(_request,response)=>{
    const publicPage = config.publicEditing && response.locals.demo.edge;
    response.type('html').send(publicPage ? template.replace('<html lang="en">','<html lang="en" data-public-workspace="true">')
      : config.edgeOriginHost ? template : index);
  });
  app.use((_request,response)=>response.status(404).type('text').send('Page not found.'));
  return app;
}
