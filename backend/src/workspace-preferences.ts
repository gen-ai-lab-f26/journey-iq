import type { DatabaseSync } from 'node:sqlite';
import type { WorkspacePreferences } from '../../shared/workspace.ts';
import { journeyTones, type JourneyChannel } from '../../shared/journeys.ts';
import { readSegmentationSettings } from './segmentation.ts';
import { integer, invalid, object, string } from './customer-validation.ts';

const channels=['email','sms'] as const;
function toneValue(value:unknown):WorkspacePreferences['tone'] {
  const normalized=String(value??'').toLowerCase();
  return journeyTones.find(tone=>tone===normalized)??'helpful';
}

export function workspacePreferences(db:DatabaseSync,workspace?:string):WorkspacePreferences {
  const row=workspace?db.prepare(`SELECT w.name,s.industry,s.business_type,s.brand_description,s.brand_tone,s.policies_json
    FROM workspaces w LEFT JOIN workspace_settings s ON s.workspace_id=w.id WHERE w.id=?`).get(workspace):undefined;
  const settings=readSegmentationSettings(db,workspace);
  const policies=object(JSON.parse(String(row?.policies_json??'{}')));
  const channelSetting=Array.isArray(policies.journeyChannels)?channels.filter(item=>(policies.journeyChannels as unknown[]).includes(item)):[...channels];
  const bounded=(value:unknown,min:number,max:number,fallback:number)=>typeof value==='number'&&Number.isInteger(value)&&value>=min&&value<=max?value:fallback;
  return {
    revision:settings.revision,name:String(row?.name??''),industry:String(row?.industry??''),businessType:String(row?.business_type??''),
    description:String(row?.brand_description??''),tone:toneValue(row?.brand_tone),currency:settings.currency,timezone:settings.timezone,
    channels:channelSetting,minimumGap:bounded(policies.minCommunicationGapDays,3,29,3),
    defaultDuration:bounded(policies.defaultJourneyDuration,7,30,14),
    exportFormat:policies.campaignExportFormat==='json'?'json':'csv',
  };
}

export function validateWorkspacePreferences(value:unknown) {
  const body=object(value);
  const name=string(body.name,'Business name',100);
  if(!name) invalid('A business name is required.');
  const currency=string(body.currency,'Currency',3).toUpperCase();
  if(!Intl.supportedValuesOf('currency').includes(currency)) invalid('Choose a supported currency.');
  const timezone=string(body.timezone,'Timezone',100);
  if(!timezone) invalid('Enter an IANA timezone such as America/New_York.');
  try{new Intl.DateTimeFormat('en',{timeZone:timezone}).format();}catch{invalid('Enter a valid IANA timezone.');}
  if(!journeyTones.some(item=>item===body.tone)) invalid('Choose a supported brand tone.');
  if(!Array.isArray(body.channels) || body.channels.length>2 || body.channels.some(item=>!channels.includes(item as JourneyChannel))) invalid('Choose supported journey channels.');
  const minimumGap=integer(body.minimumGap,'Minimum days between messages',3,29);
  const defaultDuration=integer(body.defaultDuration,'Default journey duration',7,30);
  if(minimumGap>=defaultDuration) invalid('The default duration must be longer than the communication interval.');
  if(body.exportFormat!=='csv' && body.exportFormat!=='json') invalid('Choose CSV or JSON.');
  return {name,currency,timezone,tone:String(body.tone),channels:[...new Set(body.channels as JourneyChannel[])],minimumGap,defaultDuration,
    exportFormat:body.exportFormat,industry:string(body.industry,'Industry',100),businessType:string(body.businessType,'Business type',100),
    description:string(body.description,'Business description',1000)};
}
