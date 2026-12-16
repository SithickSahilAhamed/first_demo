import {describe,it,expect} from 'vitest';
import {canOpen,duties,dutyFor,homeFor,signInDestination,grantFor,projectChoices,projectLink} from '../auth/projectDuties';
import {siteTime,workLabel} from '../pages/workDisplay';
import {focusList} from '../pages/TasksPage';

describe('Role-specific workflow',()=>{
    const grants=[{projectId:'A',grantId:'1',duty:'VERIFIER'},{projectId:'A',grantId:'2',duty:'PLANNER'},{projectId:'B',grantId:'3',duty:'ENGINEER'}];
    const user={role:'FIELD_ENGINEER'};
    it('routes specialists to work and keeps audit, onboarding and isolated demo routes',()=>{
        expect(homeFor(user.role,['REVIEW_EVIDENCE'])).toBe('/my-tasks');
        expect(homeFor(user.role,['VIEW_AUDIT_TRAIL'])).toBe('/operations/assurance');
        expect(homeFor('VENDOR',[])).toBe('/operations/parties');
        expect(homeFor('PROJECT_MANAGER',['SITE_WORKSPACE'])).toBe('/operations/dispatch');
    });
    it('keeps deep links and parameters inside the app',()=>{
        expect(signInDestination(user.role,['VIEW_PROJECTS'],{pathname:'/operations/permits',search:'?projectId=A'})).toBe('/operations/permits?projectId=A');
        expect(signInDestination(user.role,['VIEW_PROJECTS'],{pathname:'//example.invalid'})).toBe('/my-tasks');
    });
    it('resolves vendor authority from the account when duty is empty',()=>{
        expect(dutyFor({duty:null},'VENDOR')).toBe('VENDOR');
        expect(canOpen('terms',{duty:null},'VENDOR')).toBe(false);
        expect(canOpen('execution',{duty:null},'VENDOR')).toBe(true);
    });
    it('limits project-specific routes to the right duties',()=>{
        expect(canOpen('delivery',grants[0],user.role)).toBe(false);
        expect(canOpen('packages',grants[2],user.role)).toBe(false);
        expect(canOpen('extents',grants[1],user.role)).toBe(true);
        for(const [duty,info] of Object.entries(duties)){
            for(const [id] of info.slice(3))expect(canOpen(id,{duty},duty)).toBe(true);
        }
    });
    it('never substitutes another grant on an explicit stale link',()=>{
        expect(projectChoices(grants,user.role,'permits','B','1').match).toBeUndefined();
        expect(projectChoices(grants,user.role,'permits','A','missing').match).toBeUndefined();
        expect(projectChoices(grants,user.role,'permits','A','2').match).toBe(grants[1]);
    });
    it('keeps the chosen duty across pages',()=>{
        expect(grantFor({user,grants,activeGrant:grants[1]},'permits','A')).toBe(grants[1]);
        expect(projectLink('permits',grants[1],{order:'a/b'})).toBe('/operations/permits?projectId=A&grant=2&order=a%2Fb');
    });
    it('excludes inspected submissions and targets the unverified assignment',()=>{
        const items=[{status:'SUBMITTED_FOR_REVIEW',verified:true},{id:'i',status:'SUBMITTED_FOR_REVIEW',verified:false},{status:'ASSIGNED'}];
        const rows=focusList('ENGINEER',{items})[1];
        expect(rows).toHaveLength(1);
        expect(rows[0][2]).toEqual({item:'i'});
    });
    it('does not request a second boundary decision from the same authority',()=>{
        const maps=[{id:1,status:'SUBMITTED'}],approvals=[{extentId:1,duty:'ROAD'}];
        expect(focusList('ROAD',{maps,approvals})[1]).toHaveLength(0);
        expect(focusList('UTILITY',{maps,approvals})[1]).toHaveLength(1);
    });
    it('displays site times in India even when the browser is in another timezone',()=>{
        expect(siteTime('2026-12-31T19:30:00Z')).toBe('1 Jan 2027, 01:00 IST');
        expect(siteTime(null)).toBe('Unavailable');
        expect(workLabel('SUBMITTED_FOR_REVIEW')).toBe('Submitted for review');
    });
    it('selects reserved bookings by time and keeps both references for the same order',()=>{
        const bookings=['19','17','18'].map(day=>({id:day,start:'2026-12-'+day+'T06:00:00Z',orderId:'A',status:day==='18'?'RELEASED':'RESERVED'}));
        const rows=focusList('PLANNER',{orders:[{id:'A',code:'Cable'}],bookings})[1];
        expect(rows.map(row=>row[2])).toEqual([{order:'A',booking:'17'},{order:'A',booking:'19'}]);
    });
    it('shows only pending permits and carries the correct order',()=>{
        const permits=[{id:'x',status:'VERIFIED'},{id:'y',status:'PENDING'}],scopes=[{permitId:'y',orderId:'o'}];
        const rows=focusList('VERIFIER',{permits,scopes})[1];
        expect(rows).toHaveLength(1);
        expect(rows[0][2].order).toBe('o');
    });
    it('does not count a corrected progress report twice',()=>{
        const items=[{reports:[{id:1,state:'Submitted'},{id:2,state:'Confirmed',correctsId:1}]}];
        expect(focusList('LEAD',{items})[1]).toHaveLength(0);
    });
});