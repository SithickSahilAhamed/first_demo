import {describe,it,expect,afterEach} from 'vitest';
import {language,languages,setLanguage,uiText} from '../i18n/language';
import {messages} from '../i18n/messages';
import {crew} from '../pages/crew';
import {duties} from '../auth/projectDuties';
import {focusList} from '../pages/TasksPage';
describe('InfraPulse languages',()=>{
    afterEach(()=>setLanguage('en'));
    it('supports only the three configured languages',()=>{
        expect(Object.keys(languages)).toEqual(['en','hi','ta']);
        setLanguage('hi');
        for(const invalid of ['fr','constructor','en-US',null])setLanguage(invalid);
        expect(language()).toBe('hi');
        expect(uiText('Sign in')).toBe('लॉग इन करें');
    });
    it('has Hindi and Tamil for each entry and every photo instruction',()=>{
        for(const [key,[hi,ta]] of messages){
            expect(hi,key).toMatch(/[ऀ-ॿ]/);
            expect(ta,key).toMatch(/[஀-௿]/);
            expect(uiText(key,'en')).toBe(key);
        }
        for(const key of Object.keys(crew.en))for(const code of ['hi','ta'])expect(crew[code][key]).toBeTruthy();
    });
    it('covers every responsibility, handoff and quick action',()=>{
        for(const [title,guide,next,...links] of Object.values(duties)){
            for(const label of [title,guide,next,...links.map(link=>link[1])])
                for(const code of ['hi','ta'])expect(uiText(label,code),label).not.toBe(label);
        }
    });
    it('keeps identifiers and numbers intact when displaying statuses',()=>{
        expect(uiText('WA-001 · ASSIGNED','hi')).toBe('WA-001 · सौंपा गया');
        expect(uiText('Assignment (1)','ta')).toBe('பணி (1)');
        expect(uiText('PIN (optional)','ta')).toBe('அஞ்சல் குறியீடு (விருப்பம்)');
        for(const text of ['Chennai Underground Fibre','Marina Civil Works','test@example.org','120 m'])expect(uiText(text,'ta')).toBe(text);
    });
    it('preserves booking IDs when changing date locale',()=>{
        const data={orders:[],bookings:[{id:'X',orderId:'O',status:'RESERVED',start:'2027-01-20T03:30:00Z'}]};
        for(const code of Object.keys(languages))expect(focusList('PLANNER',data,code)[1][0][2]).toEqual({booking:'X',order:'O'});
    });
});
