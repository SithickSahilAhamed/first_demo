// Only format display text. Keep server values unchanged in forms and commands.
import {language} from '../i18n/language';
const times=new Map(['en','hi','ta'].map(code=>[code,new Intl.DateTimeFormat(code==='en'?'en-GB':code+'-IN',{
    timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
})]));
export const siteTime=value=>value&&Number.isFinite(Date.parse(value))?times.get(language()).format(new Date(value))+' IST':'Unavailable';
export const workLabel=value=>String(value??'').replaceAll('_',' ').toLowerCase().replace(/^./,s=>s.toUpperCase());
